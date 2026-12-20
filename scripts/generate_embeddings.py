"""Warm and validate the E5 model for the existing Render build command."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.core.embedding import EmbeddingEngine

if __name__ == "__main__":
    encoder = EmbeddingEngine()
    encoder.embed_passages(["EchoSeek"])
    print("Embedding model ready. The API indexes the configured corpus on startup.")
