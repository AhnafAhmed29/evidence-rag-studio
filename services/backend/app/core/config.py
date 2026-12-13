"""Environment configuration; all relative data paths are anchored to the repository."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[4]


class Settings(BaseSettings):
    app_name: str = "Evidence RAG Studio API"
    service_name: str = "evidence-rag-studio-api"
    environment: Literal["development", "test", "production"] = "development"
    api_v1_prefix: str = Field(default="/api/v1", pattern=r"^/[a-zA-Z0-9/_-]+$")
    data_dir: Path = ROOT / "data"
    database_url: str = ""
    migration_database_url: str = ""
    auto_migrate: bool = True
    storage: Literal["local", "s3"] = "local"
    queue: Literal["local", "celery"] = "local"
    redis_url: str = "redis://127.0.0.1:6379/0"
    s3_endpoint: str = "http://127.0.0.1:9000"
    s3_access_key: str = ""
    s3_secret_key: str = ""
    s3_bucket: str = "evidence-rag"
    cookie_secure: bool = False
    session_hours: int = Field(default=24, ge=1, le=168)
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    max_upload_mb: int = Field(default=20, ge=1, le=100)
    max_pages: int = Field(default=60, ge=1, le=200)
    max_characters: int = Field(default=500_000, ge=1000, le=2_000_000)
    parse_timeout: int = Field(default=120, ge=10, le=600)
    tesseract_cmd: str = ""
    ocr_language: str = "eng"
    embedding: Literal["hashing", "sentence-transformers"] = "hashing"
    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    embedding_revision: str = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
    reranker: Literal["overlap", "cross-encoder"] = "overlap"
    reranker_model: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"
    reranker_revision: str = "233902d25c440f23af6f7d6e94d2946bac0bee0a"
    openai_api_key: str = ""
    openai_model: str = ""
    anthropic_api_key: str = ""
    anthropic_model: str = ""
    groq_api_key: str = ""
    groq_model: str = ""
    gemini_api_key: str = ""
    gemini_model: str = ""
    gemini_max_output_tokens: int = Field(default=4096, ge=256, le=8192)
    ollama_url: str = "http://127.0.0.1:11434"
    ollama_model: str = ""
    model_timeout: int = Field(default=90, ge=5, le=300)
    embedding_dimensions: int = Field(default=384, ge=1, le=4096)
    metrics_token: str = ""
    proxy_secret: str = ""
    trusted_proxy_hosts: str = "127.0.0.1,::1"
    maintenance_seconds: int = Field(default=30, ge=1, le=3600)

    model_config = SettingsConfigDict(
        env_file=(ROOT / ".env", ROOT / "services/backend/.env"),
        env_file_encoding="utf-8",
        env_prefix="ERS_",
        extra="ignore",
    )

    @model_validator(mode="after")
    def check_production(self) -> "Settings":
        self.data_dir = self.data_dir.resolve()
        if self.environment == "production" and not self.cookie_secure:
            raise ValueError("Production requires HTTPS and ERS_COOKIE_SECURE=true.")
        if self.storage == "s3" and not (self.s3_access_key and self.s3_secret_key):
            raise ValueError("S3 credentials must be explicitly configured.")
        if self.embedding == "hashing" and self.embedding_dimensions != 384:
            raise ValueError("Hashing vectors have 384 dimensions; use a trained model for others.")
        if self.environment == "production" and not self.metrics_token:
            raise ValueError("Production requires ERS_METRICS_TOKEN.")
        return self

    @property
    def db_url(self) -> str:
        return self.database_url or "sqlite:///" + (self.data_dir / "evidence.db").as_posix()

    @property
    def origins(self) -> set[str]:
        return {x.strip().rstrip("/") for x in self.allowed_origins.split(",") if x.strip()}

    @property
    def embedding_id(self) -> str:
        return (
            "hashing-v1-384"
            if self.embedding == "hashing"
            else self.embedding_model
            + "@"
            + self.embedding_revision
            + f":{self.embedding_dimensions}"
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
