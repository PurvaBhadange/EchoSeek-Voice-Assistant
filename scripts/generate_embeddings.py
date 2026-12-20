"""Warm and validate the E5 model for the existing Render build command."""

from app.core.embedding import EmbeddingEngine

if __name__ == "__main__":
    encoder = EmbeddingEngine()
    encoder.embed_passages(["EchoSeek"])
    print("Embedding model ready. The API indexes the configured corpus on startup.")
