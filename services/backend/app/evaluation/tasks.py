"""Recoverable evaluations on the existing local/Celery dispatcher."""

import logging
import time
from typing import Any

from sqlalchemy import select, update

from app.core.config import Settings
from app.db.models import EvaluationRun
from app.db.session import Database
from app.evaluation.runner import run_evaluation

logger = logging.getLogger("ers.evaluation")


def evaluation_out(record: EvaluationRun) -> dict[str, Any]:
    return {
        **record.payload,
        "id": record.id,
        "state": record.state,
        "created_at": record.created_at,
        "error": record.error,
    }


def process_evaluation(identifier: str, owner: str, database: Database, settings: Settings) -> None:
    with database.session(owner) as session:
        claimed = session.execute(
            update(EvaluationRun)
            .where(
                EvaluationRun.id == identifier,
                EvaluationRun.owner_id == owner,
                EvaluationRun.state.in_(["pending", "processing"]),
                EvaluationRun.lease_until < time.time(),
            )
            .values(
                state="processing",
                lease_until=time.time() + 3600,
                attempts=EvaluationRun.attempts + 1,
            )
        )
        if claimed.rowcount != 1:  # type: ignore[attr-defined]
            return
        attempt = session.get(EvaluationRun, identifier).attempts  # type: ignore[union-attr]
    try:
        result = run_evaluation(settings)
        state, error = "ready", None
    except Exception:
        logger.warning("evaluation_failed")
        result, state, error = (
            {},
            "failed",
            "Evaluation failed. Check the embedding/OCR configuration and try again.",
        )
    with database.session(owner) as session:
        session.execute(
            update(EvaluationRun)
            .where(
                EvaluationRun.id == identifier,
                EvaluationRun.owner_id == owner,
                EvaluationRun.state == "processing",
                EvaluationRun.attempts == attempt,
            )
            .values(payload=result, state=state, error=error, lease_until=0)
        )


def recover_evaluations(owner: str, dispatcher: Any) -> None:
    with dispatcher.database.session(owner) as session:
        ids = list(
            session.scalars(
                select(EvaluationRun.id).where(
                    EvaluationRun.owner_id == owner,
                    EvaluationRun.state.in_(["pending", "processing"]),
                    EvaluationRun.lease_until < time.time(),
                )
            )
        )
    for identifier in ids:
        dispatcher.submit_evaluation(identifier, owner)
