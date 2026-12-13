"""Exact source offsets do not imply semantic entailment."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Citation, Document, DocumentVersion, Page, Passage
from app.schemas.workspace import RawAnswer


def locate(session: Session, owner: str, passage_id: str, start: int, end: int) -> dict[str, Any]:
    passage = session.scalar(
        select(Passage).where(
            Passage.id == passage_id,
            Passage.owner_id == owner,
        )
    )
    if passage is None or start < 0 or end <= start or end > len(passage.text):
        raise ValueError("Citation passage or character range is invalid.")
    version = session.scalar(
        select(DocumentVersion).where(
            DocumentVersion.id == passage.version_id,
            DocumentVersion.owner_id == owner,
            DocumentVersion.state == "ready",
        )
    )
    if version is None:
        raise ValueError("This source version is no longer available.")
    page = session.get(Page, passage.page_id)
    document = session.get(Document, version.document_id)
    if page is None or document is None:
        raise ValueError("The source page is unavailable.")
    absolute_start, absolute_end = passage.start + start, passage.start + end
    boxes = [
        span["box"]
        for span in page.spans
        if span["start"] < absolute_end and span["end"] > absolute_start
    ]
    if not boxes:
        raise ValueError("The citation has no resolvable source region.")
    return {
        "document_id": document.id,
        "document_name": document.name,
        "version_id": version.id,
        "page": page.number,
        "page_width": page.width,
        "page_height": page.height,
        "rotation": page.rotation,
        "provenance": page.provenance,
        "passage_id": passage.id,
        "start": start,
        "page_start": absolute_start,
        "page_end": absolute_end,
        "end": end,
        "quote": passage.text[start:end],
        "boxes": boxes,
    }


def validate_answer(
    session: Session,
    owner: str,
    answer_id: str,
    raw: RawAnswer,
    candidates: list[dict[str, Any]],
    provider: str,
) -> list[dict[str, Any]]:
    if raw.insufficient_evidence:
        if raw.claims:
            raise ValueError("An insufficient-evidence response cannot contain claims.")
        return []
    if not raw.claims:
        raise ValueError("An answer must contain at least one cited claim.")
    allowed = {p["passage_id"]: p for p in candidates}
    claims = []
    for claim in raw.claims:
        citations = []
        for reference in claim.citations:
            item = allowed.get(reference.passage_id)
            if item is None:
                raise ValueError("The model cited evidence outside the retrieved context.")
            start = reference._source_start
            if start is None:
                start = item["text"].find(reference.quote)
                if start < 0 or item["text"].find(reference.quote, start + 1) >= 0:
                    raise ValueError("The citation quote is absent or ambiguous.")
            end = start + len(reference.quote)
            if start < 0 or item["text"][start:end] != reference.quote:
                raise ValueError("The citation quote does not match the selected excerpt.")
            locator = locate(session, owner, reference.passage_id, start, end)
            if locator["quote"] != reference.quote:
                raise ValueError("The citation quote does not match the stored source.")
            citation = Citation(
                owner_id=owner,
                answer_id=answer_id,
                passage_id=reference.passage_id,
                start=start,
                end=end,
            )
            session.add(citation)
            session.flush()
            citations.append({"id": citation.id, **locator})
        exact = provider == "extractive" and any(claim.text == c["quote"] for c in citations)
        claims.append(
            {
                "text": claim.text,
                "citations": citations,
                "support_status": "EXACT_QUOTE" if exact else "NOT_VERIFIED",
                "verifier": "exact-substring-v1" if exact else None,
            }
        )
    return claims
