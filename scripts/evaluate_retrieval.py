"""Evaluate actual passage IDs on the configured corpus. No generation or private data."""

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.config import ROOT, Settings
from app.core.embedding import EmbeddingEngine
from app.core.vector_store import Store

DEMO_CASES = {
    "What is RAG?": {"p101"},
    "What is Retrieval Augmented Generation?": {"p101"},
    "Where is Goa located in India?": {"p105"},
    "गोवा भारत के किस तट पर स्थित है?": {"p105-hi"},
    "Sarvam AI किस लिए प्रसिद्ध है?": {"p106-hi"},
    "Who is the CEO of Sarvam AI?": {"p111"},
    "What is the capital of Goa?": {"p126"},
    "गोवा की जनसंख्या कितनी है?": {"p127-hi"},
    "Where is the Taj Mahal?": {"p135"},
    "Which sea borders Goa?": {"p105"},
    "When was Sarvam founded?": {"p111"},
    "What is FAISS?": {"p104"},
    "How do vector embeddings work?": {"p102"},
    "Who won the cricket world cup in 2011?": set(),
    "What is the population of Tokyo?": set(),
    "recipe for making chocolate chip cookies": set(),
}


def evaluate(store, cases):
    cfg = store.settings
    ids = {doc.id for doc in store.docs}
    if not cases or any(not expected <= ids for expected in cases.values()):
        raise ValueError("Check evaluation labels against the configured corpus")
    ranks = []
    false_positives = []
    results = []
    for query, expected in cases.items():
        vector = store.engine.embed_query(query)
        hits = store.search("evaluation", vector, cfg.top_k, cfg.score_threshold, query=query)
        returned = [h.chunk.passage_id for h in hits]
        if expected:
            ranks.append(next((i for i, pid in enumerate(returned, 1) if pid in expected), 0))
        else:
            false_positives.append(bool(hits))
        results.append({"query": query, "expected": sorted(expected), "retrieved": returned})
    return {
        "k": cfg.top_k,
        "threshold": cfg.score_threshold,
        "positives": len(ranks),
        "negatives": len(false_positives),
        "hit_rate": sum(map(bool, ranks)) / len(ranks) if ranks else None,
        "mrr": sum(1 / r for r in ranks if r) / len(ranks) if ranks else None,
        "false_positive_rate": sum(false_positives) / len(false_positives)
        if false_positives
        else None,
        "results": results,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--examples", action="store_true", help="Use the example query on every passage"
    )
    args = parser.parse_args()
    with TemporaryDirectory() as tmp:
        cfg = Settings(data_dir=Path(tmp))
        store = Store(cfg, EmbeddingEngine())
        cases = defaultdict(set)
        if not args.examples and cfg.corpus.resolve() == ROOT / "data/sample/demo.json":
            cases = DEMO_CASES
        else:
            for doc in store.docs:
                if doc.query:
                    cases[doc.query].add(doc.id)
        print(json.dumps(evaluate(store, cases), ensure_ascii=False, indent=2))
