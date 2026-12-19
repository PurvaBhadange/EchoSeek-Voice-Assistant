import struct
import wave
from io import BytesIO

from app.services.providers import ProviderError, post

LANGUAGES = {"en-IN", "hi-IN", "mr-IN", "ta-IN", "te-IN", "bn-IN"}


def validate_audio(audio: bytes) -> bytes:
    """Return validated PCM samples without the WAV container."""
    try:
        with wave.open(BytesIO(audio), "rb") as wav:
            frames = wav.getnframes()
            if (
                wav.getnchannels() != 1
                or wav.getsampwidth() != 2
                or wav.getframerate() != 16000
                or not 0 < frames <= 30 * 16000
            ):
                raise ValueError
            pcm = wav.readframes(frames)
            if len(pcm) != frames * 2:
                raise ValueError
            return pcm
    except (EOFError, wave.Error, ValueError, struct.error):
        raise ValueError("Use a mono, 16 kHz, 16-bit PCM WAV of up to 30 seconds") from None


async def transcribe(client, settings, audio, language):
    result = await post(
        client,
        "https://api.sarvam.ai/speech-to-text",
        headers={"api-subscription-key": settings.sarvam_api_key.get_secret_value()},
        files={"file": ("voice.wav", audio, "audio/wav")},
        data={"model": settings.sarvam_model, "language_code": language, "mode": "transcribe"},
    )
    if not isinstance(result, dict) or not isinstance(result.get("transcript"), str):
        raise ProviderError
    return result["transcript"].strip()
