from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore", env_ignore_empty=True)
    environment: Literal["local", "production"] = "local"
    access_key: SecretStr = SecretStr("")
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    data_dir: Path = ROOT / "data/runtime"
    corpus: Path = ROOT / "data/sample/demo.json"
    gemini_api_key: SecretStr = SecretStr("")
    sarvam_api_key: SecretStr = SecretStr("")
    gemini_model: str = Field("gemini-3.6-flash", pattern=r"^[a-zA-Z0-9.-]+$")
    whisper_enabled: bool = True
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
        if "*" in self.cors_origins:
            raise ValueError("List allowed origins explicitly")
        if self.environment == "production" and len(self.access_key.get_secret_value()) < 32:
            raise ValueError("Production requires an ACCESS_KEY of at least 32 characters")
        for field in ("data_dir", "corpus"):
            setattr(self, field, ROOT / getattr(self, field))
        return self
