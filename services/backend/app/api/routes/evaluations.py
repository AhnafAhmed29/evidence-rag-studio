"""Submit isolated fixture evaluations and poll without holding an HTTP request open."""

from contextlib import suppress
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import select

from app.api.routes.documents import Member
from app.db.models import EvaluationRun, User
from app.evaluation.tasks import evaluation_out

router = APIRouter(prefix="/evaluations", tags=["evaluation"])


@router.get("")
def evaluations(request: Request, user: Member) -> list[dict[str, Any]]:
    with request.app.state.database.session(user.id) as session:
        return [
            evaluation_out(record)
            for record in session.scalars(
                select(EvaluationRun)
                .where(EvaluationRun.owner_id == user.id)
                .order_by(EvaluationRun.created_at.desc())
                .limit(10)
            )
        ]


@router.get("/{identifier}")
def evaluation(identifier: str, request: Request, user: Member) -> dict[str, Any]:
    with request.app.state.database.session(user.id) as session:
        record = session.scalar(
            select(EvaluationRun).where(
                EvaluationRun.id == identifier, EvaluationRun.owner_id == user.id
            )
        )
        if record is None:
            raise HTTPException(404, "Evaluation not found.")
        return evaluation_out(record)


@router.post("", status_code=202)
def evaluate(request: Request, user: Member) -> dict[str, Any]:
    request.app.state.limiter.check("evaluation:" + user.id, 3, seconds=600)
    with request.app.state.database.session(user.id) as session:
        session.scalar(select(User).where(User.id == user.id).with_for_update())
        active = session.scalar(
            select(EvaluationRun).where(
                EvaluationRun.owner_id == user.id,
                EvaluationRun.state.in_(["pending", "processing"]),
            )
        )
        if active is not None:
            return evaluation_out(active)
        record = EvaluationRun(owner_id=user.id, payload={})
        session.add(record)
        session.flush()
        result = evaluation_out(record)
    with suppress(Exception):
        request.app.state.dispatcher.submit_evaluation(record.id, user.id)
    return result
