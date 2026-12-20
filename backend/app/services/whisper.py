"""Server-side speech recognition. Only the model download needs network access."""

from threading import Lock

import numpy as np

MODEL = "Systran/faster-whisper-base"
REVISION = "ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66"


def download_model():
    from huggingface_hub import snapshot_download

    return snapshot_download(
        MODEL,
        revision=REVISION,
        allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"],
    )


class Whisper:
    def __init__(self):
        from faster_whisper import WhisperModel

        self._model = WhisperModel(
            download_model(),
            device="cpu",
            compute_type="int8",
            cpu_threads=2,
            local_files_only=True,
        )
        self._lock = Lock()

    def transcribe(self, pcm: bytes, language: str) -> str:
        samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0
        # Bound CPU usage and reject excess requests instead of blocking the API.
        if not self._lock.acquire(blocking=False):
            raise BlockingIOError("Speech recognition is busy")
        try:
            segments, _ = self._model.transcribe(
                samples,
                language=language.split("-")[0],
                task="transcribe",
                vad_filter=True,
                beam_size=3,
                temperature=0.0,
                condition_on_previous_text=False,
            )
            return " ".join(s.text.strip() for s in segments if s.text.strip()).strip()
        finally:
            self._lock.release()
