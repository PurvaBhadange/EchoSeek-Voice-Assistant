import os
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


def original_render_service():
    return os.getenv("RENDER_EXTERNAL_HOSTNAME") == "echoseek-voice-assistant.onrender.com"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore", env_ignore_empty=True)
    environment: Literal["local", "production"] = "local"
    web_hosts: list[str] = []
    user_keys: dict[str, SecretStr] = {}
    ollama_url: str = Field("", pattern=r"^$|^https?://[^/?#@\s]+/?$")
    ollama_summaries: bool = False
    ollama_model: str = Field("qwen2.5:1.5b", pattern=r"^[a-zA-Z0-9./:_-]+$")
    access_key: SecretStr = SecretStr("")
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    data_dir: Path = ROOT / "data/runtime"
    corpus: Path = ROOT / "data/sample/demo.json"
    gemini_api_key: SecretStr = SecretStr("")
    sarvam_api_key: SecretStr = SecretStr("")
    gemini_model: str = Field("gemini-3.6-flash", pattern=r"^[a-zA-Z0-9.-]+$")
    # The original Render instance has 512 MiB. Keep E5 resident and let
    # the frontend offer browser/Sarvam dictation instead of loading Whisper.
    whisper_enabled: bool = Field(default_factory=lambda: not original_render_service())
    sarvam_model: Literal["saaras:v3"] = "saaras:v3"
    top_k: int = Field(3, ge=1, le=10)
    score_threshold: float = Field(0.80, ge=0, le=1)
    chunk_size: int = Field(500, ge=100, le=1200)
    chunk_overlap: int = Field(50, ge=0)
    requests_per_minute: int = Field(60, ge=1)

    @field_validator("sarvam_api_key", "gemini_api_key", "access_key")
    @classmethod
    def normalize_secret(cls, value):
        secret = value.get_secret_value().strip()
        if secret in {"your_sarvam_api_key_here", "your_gemini_api_key_here"}:
            return SecretStr("")
        return SecretStr(secret)

    @model_validator(mode="after")
    def validate_settings(self):
        if self.chunk_overlap >= self.chunk_size / 2:
            raise ValueError("Overlap must be less than half the chunk size")
        # Restrict the original Render service's legacy wildcard to its own UI.
        if self.cors_origins == ["*"] and original_render_service():
            self.cors_origins = ["https://echo-seek-voice-assistant.vercel.app"]
        if "*" in self.cors_origins:
            raise ValueError("List allowed origins explicitly")
        keys = [value.get_secret_value() for value in self.user_keys.values()]
        if any(len(key) < 32 or not key.isascii() or key.strip() != key for key in keys) or len(
            set(keys)
        ) != len(keys):
            raise ValueError("Each user needs a unique key of at least 32 ASCII characters")
        if any(not name.strip() for name in self.user_keys) or (keys and self.access_key):
            raise ValueError("Choose either named USER_KEYS or a shared ACCESS_KEY")
        if (
            self.environment == "production"
            and not keys
            and len(self.access_key.get_secret_value()) < 32
        ):
            raise ValueError("Production requires an ACCESS_KEY of at least 32 characters")
        for field in ("data_dir", "corpus"):
            setattr(self, field, ROOT / getattr(self, field))
        return self
