"""Request and response contracts shared by all API entry points."""

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, PrivateAttr, field_validator


class AccountInput(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=10, max_length=128)
    name: str = Field(default="Researcher", min_length=1, max_length=80)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        value = value.strip().casefold()
        if "@" not in value or "." not in value.rsplit("@", 1)[-1] or " " in value:
            raise ValueError("Enter a valid email address.")
        return value


class UserOut(BaseModel):
    id: str
    email: str
    name: str


class AskInput(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    document_ids: list[str] = Field(min_length=1, max_length=50)
    mode: Literal["lexical", "vector", "hybrid", "hybrid_rerank"] = "hybrid"
    provider: Literal["extractive", "openai", "anthropic", "ollama", "groq", "gemini"] = (
        "extractive"
    )


class FeedbackInput(BaseModel):
    rating: Literal[-1, 1]
    note: str = Field(default="", max_length=500)


class RawCitation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    passage_id: str
    quote: str = Field(min_length=1, max_length=2000)
    # Only the backend assigns this when it resolves a preselected excerpt.
    _source_start: int | None = PrivateAttr(default=None)


class RawClaim(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=2000)
    citations: list[RawCitation] = Field(min_length=1, max_length=5)


class RawAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    insufficient_evidence: bool
    claims: list[RawClaim] = Field(max_length=8)


class AnswerOut(BaseModel):
    id: str
    question: str
    insufficient_evidence: bool
    claims: list[dict[str, Any]]
    candidates: list[dict[str, Any]]
    diagnostics: dict[str, Any]
    created_at: float
