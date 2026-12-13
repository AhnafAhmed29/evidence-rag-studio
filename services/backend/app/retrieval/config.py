"""Validated, process-local retrieval configuration. Restart after editing YAML."""

from functools import lru_cache

import yaml
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.config import ROOT


class RetrievalConfig(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")
    version: int = 1
    candidate_limit: int = Field(default=40, ge=1, le=500)
    rrf_constant: int = Field(default=60, ge=1)
    rerank_limit: int = Field(default=24, ge=1, le=500)
    passage_characters: int = Field(default=1000, ge=100, le=10000)
    overlap_characters: int = Field(default=150, ge=0)

    @model_validator(mode="after")
    def overlap_fits(self) -> "RetrievalConfig":
        if self.overlap_characters >= self.passage_characters:
            raise ValueError("Passage overlap must be smaller than passage length.")
        return self


@lru_cache(maxsize=1)
def retrieval_config() -> RetrievalConfig:
    return RetrievalConfig.model_validate(
        yaml.safe_load((ROOT / "configs/retrieval.yaml").read_text("utf-8"))
    )
