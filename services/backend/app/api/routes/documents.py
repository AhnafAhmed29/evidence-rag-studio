"""Authenticated document operations. Original bytes never become public static files."""

import hashlib
import time
from contextlib import suppress
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.dependencies import current_user
from app.db.models import (
    AnswerDocument,
    AnswerRun,
    AuditEvent,
    Document,
    DocumentVersion,
    IngestionJob,
    Page,
    User,
    new_id,
)
from app.documents.maintenance import cleanup_objects, invalidate_renders, queue_object
from app.documents.rendering import page_png
from app.documents.validation import validate_upload

router = APIRouter(prefix="/documents", tags=["documents"])
Member = Annotated[User, Depends(current_user)]


def owned_document(session: Session, owner: str, document_id: str, lock: bool = False) -> Document:
    statement = select(Document).where(Document.id == document_id, Document.owner_id == owner)
    document = session.scalar(statement.with_for_update() if lock else statement)
    if document is None:
        raise HTTPException(404, "Document not found.")
    return document


def current_version(
    session: Session, owner: str, document_id: str, lock: bool = False
) -> DocumentVersion:
    statement = (
        select(DocumentVersion)
        .where(
            DocumentVersion.document_id == document_id,
            DocumentVersion.owner_id == owner,
        )
        .order_by(DocumentVersion.number.desc())
        .limit(1)
    )
    if lock:
        statement = statement.with_for_update()
    version = session.scalar(statement)
    if version is None:
        raise HTTPException(404, "Document version not found.")
    return version


def document_out(document: Document, version: DocumentVersion) -> dict[str, Any]:
    return {
        "id": document.id,
        "name": document.name,
        "created_at": document.created_at,
        "version": version.number,
        "version_id": version.id,
        "mime": version.mime,
        "size": version.size,
        "sha256": version.sha256,
        "state": version.state,
        "page_count": version.page_count,
        "error": version.error,
        "warnings": version.warnings,
    }


def remove_related_answers(session: Session, owner: str, document_id: str) -> None:
    related = select(AnswerDocument.answer_id).where(
        AnswerDocument.owner_id == owner, AnswerDocument.document_id == document_id
    )
    session.execute(delete(AnswerRun).where(AnswerRun.owner_id == owner, AnswerRun.id.in_(related)))
    session.flush()


@router.get("")
def list_documents(request: Request, user: Member) -> list[dict[str, Any]]:
    request.app.state.dispatcher.recover(user.id)
    with request.app.state.database.session(user.id) as session:
        documents = list(
            session.scalars(
                select(Document)
                .where(
                    Document.owner_id == user.id,
                )
                .order_by(Document.created_at.desc(), Document.id)
            )
        )
        return [document_out(doc, current_version(session, user.id, doc.id)) for doc in documents]


@router.post("", status_code=202)
async def upload_document(
    request: Request,
    user: Member,
    file: Annotated[UploadFile, File()],
    document_id: Annotated[str | None, Form()] = None,
) -> dict[str, Any]:
    request.app.state.limiter.check("upload:" + user.id, 20)
    maximum = request.app.state.settings.max_upload_mb * 1024 * 1024
    if int(request.headers.get("content-length", "0") or 0) > maximum + 65536:
        raise HTTPException(413, f"Uploads are limited to {maximum // 1048576} MB.")
    chunks: list[bytes] = []
    count = 0
    checksum = hashlib.sha256()
    try:
        while block := await file.read(65536):
            count += len(block)
            if count > maximum:
                raise HTTPException(413, f"Uploads are limited to {maximum // 1048576} MB.")
            chunks.append(block)
            checksum.update(block)
    finally:
        await file.close()
    data = b"".join(chunks)
    name, mime = validate_upload(file.filename or "untitled", file.content_type, data)
    digest = checksum.hexdigest()
    key = new_id()
    with request.app.state.database.session(user.id) as session:
        document = owned_document(session, user.id, document_id, lock=True) if document_id else None
        # A version row lock serializes updates to an existing logical document.
        previous = current_version(session, user.id, document.id, lock=True) if document else None
        if document is not None and previous and previous.sha256 == digest:
            return {**document_out(document, previous), "duplicate": True}
        if document is None:
            # Duplicates are scoped to the current owner; no cross-user existence signal.
            duplicate = session.scalar(
                select(DocumentVersion)
                .where(
                    DocumentVersion.owner_id == user.id,
                    DocumentVersion.sha256 == digest,
                    DocumentVersion.state.in_(["pending", "processing", "ready", "failed"]),
                )
                .order_by(DocumentVersion.created_at.desc())
            )
            if duplicate:
                existing = owned_document(session, user.id, duplicate.document_id)
                return {**document_out(existing, duplicate), "duplicate": True}
            document = Document(owner_id=user.id, name=name)
            session.add(document)
            session.flush()
        else:
            remove_related_answers(session, user.id, document.id)
            invalidate_renders(session, user.id, [previous.id] if previous else [])
            document.name = name
            for older in session.scalars(
                select(DocumentVersion).where(
                    DocumentVersion.document_id == document.id,
                    DocumentVersion.owner_id == user.id,
                )
            ):
                older.state = "superseded"
        request.app.state.storage.put(key, data)
        try:
            version = DocumentVersion(
                owner_id=user.id,
                document_id=document.id,
                number=previous.number + 1 if previous else 1,
                sha256=digest,
                mime=mime,
                size=count,
                object_key=key,
                state="pending",
            )
            session.add(version)
            session.flush()
            job = IngestionJob(owner_id=user.id, version_id=version.id)
            session.add(job)
            session.add(AuditEvent(owner_id=user.id, action="document_uploaded"))
            session.flush()
            result = document_out(document, version)
            job_id = job.id
            session.commit()
        except Exception:
            request.app.state.storage.delete(key)
            raise
    # The committed pending job is recovered on the next authenticated list request.
    with suppress(Exception):
        request.app.state.dispatcher.submit(job_id, user.id)
    return {**result, "duplicate": False}


@router.get("/{document_id}")
def get_document(document_id: str, request: Request, user: Member) -> dict[str, Any]:
    with request.app.state.database.session(user.id) as session:
        document = owned_document(session, user.id, document_id)
        version = current_version(session, user.id, document_id)
        pages = list(
            session.scalars(
                select(Page)
                .where(
                    Page.owner_id == user.id,
                    Page.version_id == version.id,
                )
                .order_by(Page.number)
            )
        )
        versions = list(
            session.scalars(
                select(DocumentVersion)
                .where(
                    DocumentVersion.owner_id == user.id,
                    DocumentVersion.document_id == document_id,
                )
                .order_by(DocumentVersion.number.desc())
            )
        )
        return {
            **document_out(document, version),
            "pages": [
                {
                    "number": p.number,
                    "width": p.width,
                    "height": p.height,
                    "provenance": p.provenance,
                    "text": p.text,
                }
                for p in pages
            ],
            "versions": [
                {"number": v.number, "state": v.state, "size": v.size, "created_at": v.created_at}
                for v in versions
            ],
        }


@router.get("/{document_id}/download")
def download_document(document_id: str, request: Request, user: Member) -> Response:
    with request.app.state.database.session(user.id) as session:
        document = owned_document(session, user.id, document_id)
        version = current_version(session, user.id, document_id)
        data = request.app.state.storage.get(version.object_key)
    return Response(
        data,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": "attachment; filename*=UTF-8''" + quote(document.name),
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/{document_id}/pages/{number}/image")
def page_image(document_id: str, number: int, request: Request, user: Member) -> Response:
    request.app.state.limiter.check("render:" + user.id, 100)
    with request.app.state.database.session(user.id) as session:
        owned_document(session, user.id, document_id)
        version = current_version(session, user.id, document_id)
        if version.state != "ready":
            raise HTTPException(409, "The document is not ready.")
        page = session.scalar(
            select(Page).where(
                Page.owner_id == user.id,
                Page.version_id == version.id,
                Page.number == number,
            )
        )
        if page is None:
            raise HTTPException(404, "Page not found.")
        version_id = version.id
    rendered = page_png(
        user.id,
        version_id,
        number,
        request.app.state.database,
        request.app.state.storage,
        request.app.state.settings,
    )
    return Response(
        rendered,
        media_type="image/png",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.post("/{document_id}/retry", status_code=202)
def retry_document(document_id: str, request: Request, user: Member) -> dict[str, str]:
    with request.app.state.database.session(user.id) as session:
        owned_document(session, user.id, document_id, lock=True)
        version = current_version(session, user.id, document_id, lock=True)
        job = session.scalar(
            select(IngestionJob).where(
                IngestionJob.version_id == version.id,
                IngestionJob.owner_id == user.id,
            )
        )
        if job is None:
            raise HTTPException(404, "Ingestion job not found.")
        if job.state == "processing" and job.lease_until > time.time():
            raise HTTPException(409, "This document is already processing.")
        remove_related_answers(session, user.id, document_id)
        invalidate_renders(session, user.id, [version.id])
        version.index_revision = new_id()
        request.app.state.database.retrieval_cache.invalidate(user.id, [version.id])
        version.state, version.error = "pending", None
        job.state, job.lease_until = "pending", 0
        job_id = job.id
    with suppress(Exception):
        request.app.state.dispatcher.submit(job_id, user.id)
    return {"state": "pending"}


@router.delete("/{document_id}", status_code=204)
def delete_document(document_id: str, request: Request, user: Member) -> None:
    with request.app.state.database.session(user.id) as session:
        document = owned_document(session, user.id, document_id, lock=True)
        current_version(session, user.id, document_id, lock=True)
        versions = list(
            session.scalars(
                select(DocumentVersion).where(
                    DocumentVersion.document_id == document_id,
                    DocumentVersion.owner_id == user.id,
                )
            )
        )
        invalidate_renders(session, user.id, [v.id for v in versions])
        for version in versions:
            queue_object(session, user.id, version.object_key)
        request.app.state.database.retrieval_cache.invalidate(user.id, [v.id for v in versions])
        remove_related_answers(session, user.id, document_id)
        session.delete(document)
        session.add(AuditEvent(owner_id=user.id, action="document_deleted"))

    cleanup_objects(user.id, request.app.state.database, request.app.state.storage)
