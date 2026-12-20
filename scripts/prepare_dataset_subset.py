"""Import the selected translated passages from a pinned MSMARCO-XI validation file."""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.core.chunker import Document

REVISION = "bf5cdc1f26e581e519018e434db14edd1b77602b"
DATASET = "ai4bharat/MSMARCO-XI"
LANGUAGES = {
    "hi": "hin",
    "bn": "ben",
    "mr": "mar",
    "ta": "tam",
    "te": "tel",
    "gu": "guj",
    "kn": "kan",
    "ml": "mal",
    "or": "ori",
    "pa": "pan",
    "as": "asm",
    "ne": "nep",
    "sa": "san",
    "ur": "urd",
}


def selected(rows, language):
    for row in rows:
        fields = row["passages"]
        for i, (flag, text) in enumerate(
            zip(fields["is_selected"], fields["Translated_passages"], strict=True)
        ):
            if flag != 1 or not text or not text.strip() or not row["query"]:
                continue
            qid = row["query_id"]
            yield Document(
                id=f"xi-{language}-{qid}-{i}",
                title=f"MS MARCO · {language} · {qid}/{i}",
                text=text,
                source=f"{DATASET} validation {language} @ {REVISION[:8]}",
                language=language,
                url=f"https://huggingface.co/datasets/{DATASET}/tree/{REVISION}/validation",
                query=row["query"],
            )


def main():
    # Existing Render builds call this without arguments before indexing.
    # Use the bundled corpus instead of downloading a second dataset.
    if len(sys.argv) == 1:
        from app.core.vector_store import read_corpus

        print(f"Validated {len(read_corpus(ROOT / 'data/sample/demo.json'))} sample passages")
        return
    import pyarrow.parquet as pq
    from huggingface_hub import hf_hub_download

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--language", choices=LANGUAGES, default="hi")
    parser.add_argument("--limit", type=int, default=100)
    args = parser.parse_args()
    if not 1 <= args.limit <= 2000:
        parser.error("Choose 1–2000 passages")
    lang = args.language
    path = hf_hub_download(
        DATASET, f"validation/{LANGUAGES[lang]}val.parquet", repo_type="dataset", revision=REVISION
    )
    table = pq.ParquetFile(path)
    docs = {}
    for batch in table.iter_batches(batch_size=64, columns=["query_id", "passages", "query"]):
        for doc in selected(batch.to_pylist(), lang):
            docs[doc.id] = doc.model_dump(mode="json")
            if len(docs) == args.limit:
                break
        if len(docs) == args.limit:
            break
    if len(docs) != args.limit:
        raise RuntimeError("Insufficient selected passages")
    output = ROOT / f"data/runtime/msmarco-{lang}.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    tmp = output.with_suffix(".tmp")
    tmp.write_text(json.dumps(list(docs.values()), ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(output)
    print(f"Imported {len(docs)} selected passages. Set CORPUS={output.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
