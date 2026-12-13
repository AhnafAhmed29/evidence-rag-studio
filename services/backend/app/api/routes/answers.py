"""Slow generation uses a snapshot; citations and answer persistence commit atomically."""

import io
import time
from typing import Any

from fastapi import APIRouter, HTTPException, Request, Response
from PIL import Image
from sqlalchemy import select

from app import __version__
from app.api.routes.documents import Member, current_version, owned_document
from app.citations.resolve import locate, validate_answer
from app.db.models import (
    AnswerDocument,
    AnswerRun,
    AuditEvent,
    Citation,
    DocumentVersion,
    Feedback,
    Page,
    new_id,
)
from app.documents.rendering import page_png
from app.generation.errors import ProviderFailure, ProviderLimit
from app.generation.providers import enabled_providers, generate
from app.retrieval.engine import retrieve
from app.schemas.workspace import AnswerOut, AskInput, FeedbackInput

router = APIRouter(tags=["answers"])


@router.get("/capabilities")
def capabilities(request: Request, _user: Member) -> dict[str, Any]:
    settings = request.app.state.settings
    return {
        "providers": enabled_providers(settings),
        "embedding": settings.embedding_id,
        "reranker": settings.reranker,
        "storage": settings.storage,
        "queue": settings.queue,
        "max_upload_mb": settings.max_upload_mb,
        "max_pages": settings.max_pages,
        "version": __version__,
        "semantic_support_verifier": "not_configured",
    }


@router.post("/answers", response_model=AnswerOut)
def ask(payload: AskInput, request: Request, user: Member) -> dict[str, Any]:
    request.app.state.limiter.check("answer:" + user.id, 20)
    settings = request.app.state.settings
    started = time.perf_counter()
    snapshots = {}
    with request.app.state.database.session(user.id) as session:
        for document_id in sorted(set(payload.document_ids)):
            owned_document(session, user.id, document_id)
            version = current_version(session, user.id, document_id)
            if version.state != "ready":
                raise HTTPException(409, "Every selected document must finish indexing first.")
            snapshots[document_id] = (version.id, version.index_revision)
        retrieval_started = time.perf_counter()
        try:
            candidates = retrieve(
                session, user.id, payload.question, payload.document_ids, payload.mode, settings
            )
        except (ValueError, ImportError) as exc:
            raise HTTPException(409, str(exc)) from exc
        retrieval_ms = (time.perf_counter() - retrieval_started) * 1000
    try:
        raw, usage = generate(payload.provider, payload.question, candidates, settings)
    except ProviderLimit as exc:
        headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after is not None else None
        raise HTTPException(429, detail=exc.detail(), headers=headers) from exc
    except ProviderFailure as exc:
        raise HTTPException(exc.status, detail=exc.detail()) from exc
    except ValueError as exc:
        raise HTTPException(
            422, "The answer provider is unavailable or returned invalid structured output."
        ) from exc
    except Exception as exc:
        raise HTTPException(
            502, "The answer provider failed. Check its configuration or try extractive mode."
        ) from exc
    # Recheck under short, ordered locks only after all provider I/O has completed.
    with request.app.state.database.session(user.id) as session:
        for document_id, snapshot in sorted(snapshots.items()):
            try:
                owned_document(session, user.id, document_id, lock=True)
                version = current_version(session, user.id, document_id, lock=True)
            except HTTPException as exc:
                raise HTTPException(
                    409, "A selected source changed while answering. Ask again."
                ) from exc
            if version.state != "ready" or (version.id, version.index_revision) != snapshot:
                raise HTTPException(409, "A selected source changed while answering. Ask again.")
        run_id = new_id()
        run = AnswerRun(
            id=run_id,
            owner_id=user.id,
            question=payload.question,
            document_ids=payload.document_ids,
            payload={},
        )
        session.add(run)
        session.flush()
        session.add_all(
            [
                AnswerDocument(owner_id=user.id, answer_id=run_id, document_id=doc)
                for doc in snapshots
            ]
        )
        try:
            claims = validate_answer(session, user.id, run_id, raw, candidates, payload.provider)
        except ValueError as exc:
            raise HTTPException(
                502,
                (
                    "The answer failed citation validation. No answer was saved. A "
                    "quote may be absent or repeated; try local extractive mode or "
                    "ask for a more specific passage."
                ),
            ) from exc
        result = {
            "id": run_id,
            "question": payload.question,
            "insufficient_evidence": raw.insufficient_evidence,
            "claims": claims,
            "candidates": candidates,
            "created_at": time.time(),
            "diagnostics": {
                "mode": payload.mode,
                "provider": payload.provider,
                "embedding": settings.embedding_id,
                "reranker": settings.reranker if payload.mode == "hybrid_rerank" else None,
                "retrieval_ms": round(retrieval_ms, 2),
                "total_ms": round((time.perf_counter() - started) * 1000, 2),
                "candidate_count": len(candidates),
                **usage,
            },
        }
        run.payload = result
        session.add(AuditEvent(owner_id=user.id, action="answer_created"))
    return result


@router.get("/answers")
def history(request: Request, user: Member) -> list[dict[str, Any]]:
    with request.app.state.database.session(user.id) as session:
        return [
            dict(row._mapping)
            for row in session.execute(
                select(AnswerRun.id, AnswerRun.question, AnswerRun.created_at)
                .where(AnswerRun.owner_id == user.id)
                .order_by(AnswerRun.created_at.desc(), AnswerRun.id)
                .limit(30)
            )
        ]


@router.get("/answers/{answer_id}", response_model=AnswerOut)
def answer_detail(answer_id: str, request: Request, user: Member) -> dict[str, Any]:
    with request.app.state.database.session(user.id) as session:
        record = session.scalar(
            select(AnswerRun).where(AnswerRun.id == answer_id, AnswerRun.owner_id == user.id)
        )
        if record is None:
            raise HTTPException(404, "Answer not found.")
        return dict(record.payload)


@router.get("/citations/{citation_id}")
def citation(citation_id: str, request: Request, user: Member) -> dict[str, Any]:
    with request.app.state.database.session(user.id) as session:
        record = session.scalar(
            select(Citation).where(
                Citation.id == citation_id,
                Citation.owner_id == user.id,
            )
        )
        if record is None:
            raise HTTPException(404, "Citation not found.")
        try:
            return {
                "id": record.id,
                **locate(session, user.id, record.passage_id, record.start, record.end),
            }
        except ValueError as exc:
            raise HTTPException(404, "This evidence is no longer available.") from exc


@router.post("/answers/{answer_id}/feedback")
def feedback(
    answer_id: str, payload: FeedbackInput, request: Request, user: Member
) -> dict[str, str]:
    with request.app.state.database.session(user.id) as session:
        answer = session.scalar(
            select(AnswerRun).where(
                AnswerRun.id == answer_id,
                AnswerRun.owner_id == user.id,
            )
        )
        if answer is None:
            raise HTTPException(404, "Answer not found.")
        record = session.scalar(
            select(Feedback).where(
                Feedback.answer_id == answer_id,
                Feedback.owner_id == user.id,
            )
        )
        if record is None:
            session.add(Feedback(owner_id=user.id, answer_id=answer_id, **payload.model_dump()))
        else:
            record.rating, record.note = payload.rating, payload.note
    return {"status": "saved"}


@router.get("/citations/{citation_id}/crop")
def citation_crop(citation_id: str, request: Request, user: Member) -> Response:
    request.app.state.limiter.check("render:" + user.id, 100)
    with request.app.state.database.session(user.id) as session:
        record = session.scalar(
            select(Citation).where(
                Citation.id == citation_id,
                Citation.owner_id == user.id,
            )
        )
        if record is None:
            raise HTTPException(404, "Citation not found.")
        try:
            locator = locate(session, user.id, record.passage_id, record.start, record.end)
        except ValueError as exc:
            raise HTTPException(404, "This evidence is no longer available.") from exc
        version = session.get(DocumentVersion, locator["version_id"])
        page = session.scalar(
            select(Page).where(
                Page.owner_id == user.id,
                Page.version_id == locator["version_id"],
                Page.number == locator["page"],
            )
        )
        if version is None or page is None:
            raise HTTPException(404, "Citation not found.")
        version_id, number = version.id, page.number
    png = page_png(
        user.id,
        version_id,
        number,
        request.app.state.database,
        request.app.state.storage,
        request.app.state.settings,
    )
    with Image.open(io.BytesIO(png)) as image:
        boxes = locator["boxes"]
        bounds = (
            max(0, int(min(b[0] for b in boxes) * image.width) - 16),
            max(0, int(min(b[1] for b in boxes) * image.height) - 16),
            min(image.width, int(max(b[2] for b in boxes) * image.width) + 16),
            min(image.height, int(max(b[3] for b in boxes) * image.height) + 16),
        )
        output = io.BytesIO()
        image.crop(bounds).save(output, format="PNG")
    return Response(
        output.getvalue(), media_type="image/png", headers={"Cache-Control": "private, no-store"}
    )
