"""Shared public corpus plus bounded, session-specific SQLite snapshots."""

import json
import sqlite3
from contextlib import contextmanager
from hashlib import sha256

import faiss
import numpy as np
from app.core.chunker import Chunk, Document, split_document
from app.core.embedding import DIM
from app.core.evidence import PERSONAL, complete_sentences, focused_hits, intent
from app.core.hybrid import Hit, Keywords, hybrid_search
from app.core.profiles import profile_hits
from pydantic import TypeAdapter


def read_corpus(path):
    docs = TypeAdapter(list[Document]).validate_json(path.read_bytes())
    if len({doc.id for doc in docs}) != len(docs):
        raise ValueError("Duplicate corpus IDs")
    return docs


class Index:
    def __init__(self, chunks, matrix):
        if matrix.shape != (len(chunks), DIM) or not np.allclose(
            np.linalg.norm(matrix, axis=1), 1, atol=1e-4
        ):
            raise ValueError("Invalid vector count, dimension or normalization")
        self.chunks = chunks
        self.keywords = Keywords(chunks)
        self.index = faiss.IndexFlatIP(DIM)
        self.index.add(np.ascontiguousarray(matrix, dtype=np.float32))

    def search(self, vector, k, threshold):
        if not self.chunks:
            return []
        scores, ids = self.index.search(vector.reshape(1, -1), min(k, len(self.chunks)))
        return [
            Hit(chunk=self.chunks[i], score=float(score))
            for i, score in zip(ids[0], scores[0])
            if score >= threshold
        ]


class DuplicateDocument(ValueError):
    pass


class Store:
    def __init__(self, settings, engine):
        self.settings = settings
        self.engine = engine
        self.docs = read_corpus(settings.corpus)
        self.base = None
        if self.docs:
            chunks = [c for doc in self.docs for c in self.chunks(doc)]
            self.base = Index(chunks, engine.embed_passages([c.text for c in chunks]))
        settings.data_dir.mkdir(parents=True, exist_ok=True)
        self.path = settings.data_dir / "echo.sqlite3"
        with self.db() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS model (id INTEGER PRIMARY KEY, fingerprint TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS documents (
                id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL,
                digest TEXT NOT NULL, UNIQUE(owner,digest));
            CREATE TABLE IF NOT EXISTS chunks (
                doc TEXT REFERENCES documents(id) ON DELETE CASCADE,
                metadata TEXT NOT NULL, vector BLOB NOT NULL);
            CREATE INDEX IF NOT EXISTS chunks_doc ON chunks(doc);
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY, owner TEXT NOT NULL, payload TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS history_owner ON history(owner,id);
            """)
            db.execute("INSERT OR IGNORE INTO model VALUES(1,?)", (engine.fingerprint,))
            if (
                db.execute("SELECT fingerprint FROM model WHERE id=1").fetchone()[0]
                != engine.fingerprint
            ):
                raise RuntimeError(
                    "Stored vectors use a different model. Reindex into a new DATA_DIR."
                )

    @contextmanager
    def db(self):
        db = sqlite3.connect(self.path, timeout=10)
        try:
            db.execute("PRAGMA foreign_keys=ON")
            with db:
                yield db
        finally:
            db.close()

    def chunks(self, doc):
        return split_document(
            doc, self.settings.chunk_size, self.settings.chunk_overlap, self.engine.fits
        )

    def ingest(self, owner, doc):
        digest = sha256(doc.text.encode()).hexdigest()
        chunks = list(self.chunks(doc))
        if not chunks or len(chunks) > 256:
            raise ValueError("Upload must produce between 1 and 256 chunks")
        vectors = self.engine.embed_passages([c.text for c in chunks])
        Index(chunks, vectors)  # Validate the entire batch before publishing it.
        with self.db() as db:
            db.execute("BEGIN IMMEDIATE")
            count = db.execute(
                "SELECT count(*) FROM chunks JOIN documents ON documents.id=chunks.doc WHERE owner=?",
                (owner,),
            ).fetchone()[0]
            if count + len(chunks) > 1000:
                raise ValueError("Workspace limit reached. Remove documents before uploading more.")
            try:
                db.execute(
                    "INSERT INTO documents VALUES(?,?,?,?)", (doc.id, owner, doc.title, digest)
                )
            except sqlite3.IntegrityError as exc:
                raise DuplicateDocument("This document is already indexed") from exc
            db.executemany(
                "INSERT INTO chunks VALUES(?,?,?)",
                [
                    (doc.id, c.model_dump_json(), v.astype("<f4").tobytes())
                    for c, v in zip(chunks, vectors, strict=True)
                ],
            )
        return len(chunks)

    def search(self, owner, vector, k, threshold, document_id=None, query=None, answering=False):
        # A selected upload replaces the shared library for this request.
        indexes = [self.base] if self.base and document_id is None else []
        if answering and PERSONAL.search(query):
            indexes = []
        with self.db() as db:
            rows = db.execute(
                """SELECT metadata,vector FROM chunks JOIN documents ON documents.id=chunks.doc
                WHERE owner=? AND (? IS NULL OR documents.id=?) ORDER BY chunks.rowid""",
                (owner, document_id, document_id),
            ).fetchall()
        if document_id is not None and not rows:
            raise ValueError("Document unavailable. Choose another file in Library.")
        request = intent(query) if answering else None
        if request and not rows:
            return []
        if rows:
            private = Index(
                [Chunk.model_validate_json(m) for m, _ in rows],
                np.stack([np.frombuffer(v, dtype="<f4") for _, v in rows]),
            )
            if request:
                return focused_hits(private, request, self.engine, vector, k, threshold)
            if answering:
                profile = profile_hits(private.chunks, query, self.engine, vector, threshold, k)
                if profile is not None:
                    return profile
            indexes.append(private)
        if query:
            hits = hybrid_search(indexes, query, vector, k, threshold)
            if answering and rows:
                return complete_sentences(hits, private.chunks)
            return hits
        hits = [h for index in indexes for h in index.search(vector, k, threshold)]
        return sorted(hits, key=lambda hit: hit.score, reverse=True)[:k]

    def documents(self, owner):
        with self.db() as db:
            return [
                {"id": i, "title": t, "chunks": n}
                for i, t, n in db.execute(
                    "SELECT id,title,count(*) FROM documents JOIN chunks ON id=doc WHERE owner=? GROUP BY id ORDER BY documents.rowid DESC",
                    (owner,),
                )
            ]

    def delete(self, owner, doc_id):
        with self.db() as db:
            return db.execute(
                "DELETE FROM documents WHERE owner=? AND id=?", (owner, doc_id)
            ).rowcount

    def record(self, owner, item):
        with self.db() as db:
            db.execute(
                "INSERT INTO history(owner,payload) VALUES(?,?)",
                (owner, json.dumps(item, ensure_ascii=False)),
            )
            db.execute(
                "DELETE FROM history WHERE owner=? AND id NOT IN (SELECT id FROM history WHERE owner=? ORDER BY id DESC LIMIT 50)",
                (owner, owner),
            )

    def history(self, owner):
        with self.db() as db:
            return [
                json.loads(payload)
                for (payload,) in db.execute(
                    "SELECT payload FROM history WHERE owner=? ORDER BY id DESC", (owner,)
                )
            ]

    def clear(self, owner):
        with self.db() as db:
            db.execute("DELETE FROM history WHERE owner=?", (owner,))
