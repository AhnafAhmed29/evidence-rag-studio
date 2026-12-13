"""Execute four retrieval modes against a checked-in, redistributable smoke corpus."""

import hashlib
import importlib.metadata
import json
import os
import platform
import random
import statistics
import subprocess
import sys
import tempfile
import textwrap
import time
from pathlib import Path
from typing import Any

from sqlalchemy import select

from app.core.config import ROOT, Settings
from app.db.models import Document, DocumentVersion, IngestionJob, User
from app.db.session import Database
from app.documents.storage import LocalStorage
from app.generation.providers import extractive_answer
from app.ingestion.jobs import process_job
from app.retrieval.engine import Mode, retrieve


def percentile(values: list[float], fraction: float) -> float:
    ordered = sorted(values)
    index = (len(ordered) - 1) * fraction
    low = int(index)
    high = min(low + 1, len(ordered) - 1)
    return ordered[low] + (ordered[high] - ordered[low]) * (index - low)


def bootstrap_interval(values: list[float], seed: int = 0) -> list[float] | None:
    if not values:
        return None
    randomizer = random.Random(seed)
    means = [statistics.mean(randomizer.choices(values, k=len(values))) for _ in range(2000)]
    return [round(percentile(means, 0.025), 6), round(percentile(means, 0.975), 6)]


def run_evaluation(settings: Settings) -> dict[str, Any]:
    fixture_path = ROOT / "evals/questions.json"
    questions = json.loads(fixture_path.read_text("utf-8"))
    config_bytes = (ROOT / "configs/retrieval.yaml").read_bytes()
    with tempfile.TemporaryDirectory(prefix="ers-eval-") as temporary:
        local = settings.model_copy(
            update={
                "data_dir": Path(temporary),
                "database_url": "",
                "migration_database_url": "",
                "auto_migrate": True,
                "storage": "local",
                "queue": "local",
            }
        )
        database = Database(local)
        database.initialize()
        storage = LocalStorage(Path(temporary) / "objects")
        ids: dict[str, str] = {}
        with database.session() as session:
            user = User(
                email="evaluation@example.invalid", name="Evaluation", password_hash="disabled"
            )
            session.add(user)
            session.flush()
            owner = user.id
        try:
            for path in sorted((ROOT / "evals/corpus").glob("*.md")):
                data = path.read_bytes()
                with database.session(owner) as session:
                    document = Document(owner_id=owner, name=path.name)
                    session.add(document)
                    session.flush()
                    version = DocumentVersion(
                        owner_id=owner,
                        document_id=document.id,
                        number=1,
                        sha256=hashlib.sha256(data).hexdigest(),
                        mime="text/markdown",
                        size=len(data),
                        object_key=document.id,
                    )
                    session.add(version)
                    session.flush()
                    job = IngestionJob(owner_id=owner, version_id=version.id)
                    session.add(job)
                    session.flush()
                    storage.put(document.id, data)
                    ids[path.name] = document.id
                    job_id = job.id
                process_job(
                    job_id,
                    owner,
                    database,
                    storage,
                    local,
                    identity_seed="northstar-v2:" + path.name,
                )
            with database.session(owner) as session:
                versions = list(
                    session.scalars(
                        select(DocumentVersion).where(
                            DocumentVersion.owner_id == owner,
                        )
                    )
                )
                if any(version.state != "ready" for version in versions):
                    raise ValueError("The evaluation corpus could not be indexed.")
                runs = []
                modes: list[Mode] = ["lexical", "vector", "hybrid", "hybrid_rerank"]
                for mode in modes:
                    records = []
                    for question in questions:
                        started = time.perf_counter()
                        candidates = retrieve(
                            session,
                            owner,
                            question["question"],
                            list(ids.values()),
                            mode,
                            local,
                            limit=10,
                        )
                        answer = extractive_answer(question["question"], candidates)
                        milliseconds = (time.perf_counter() - started) * 1000
                        references = question["references"]
                        matches = [
                            [
                                i + 1
                                for i, item in enumerate(candidates)
                                if "\n".join(
                                    textwrap.wrap(ref["quote"], width=88, break_long_words=True)
                                )
                                in item["text"]
                                and item["document_id"] == ids[ref["document"]]
                            ]
                            for ref in references
                        ]
                        ranks = [r[0] if r else None for r in matches]
                        first = min((r for r in ranks if r is not None), default=None)
                        expected_abstention = not references
                        records.append(
                            {
                                "question": question["question"],
                                "kind": question["kind"],
                                "first_relevant_rank": first,
                                "reference_ranks": ranks,
                                "recall_at_5": sum(r is not None and r <= 5 for r in ranks)
                                / len(ranks)
                                if ranks
                                else None,
                                "recall_at_10": sum(r is not None and r <= 10 for r in ranks)
                                / len(ranks)
                                if ranks
                                else None,
                                "complete_evidence_at_5": float(
                                    bool(ranks) and all(r is not None and r <= 5 for r in ranks)
                                )
                                if ranks
                                else None,
                                "reciprocal_rank": (1 / first if first else 0) if ranks else None,
                                "reference_text_match": all(
                                    any(
                                        ref["quote"] == claim.text.replace("\n", " ")
                                        for claim in answer.claims
                                    )
                                    for ref in references
                                )
                                if references
                                else None,
                                "abstained": answer.insufficient_evidence,
                                "expected_abstention": expected_abstention,
                                "abstention_correct": float(
                                    answer.insufficient_evidence == expected_abstention
                                ),
                                "latency_ms": round(milliseconds, 3),
                            }
                        )
                    times = [row["latency_ms"] for row in records]
                    answerable = [r for r in records if not r["expected_abstention"]]
                    unanswerable = [r for r in records if r["expected_abstention"]]
                    metrics = {
                        "recall_at_5": "recall_at_5",
                        "recall_at_10": "recall_at_10",
                        "mrr": "reciprocal_rank",
                    }
                    runs.append(
                        {
                            "mode": mode,
                            "questions": len(records),
                            "recall_at_5": statistics.mean(r["recall_at_5"] for r in answerable),
                            "recall_at_10": statistics.mean(r["recall_at_10"] for r in answerable),
                            "mrr": statistics.mean(r["reciprocal_rank"] for r in answerable),
                            "reference_text_match": statistics.mean(
                                r["reference_text_match"] for r in answerable
                            ),
                            "answerable_questions": len(answerable),
                            "unanswerable_questions": len(unanswerable),
                            "complete_evidence_at_5": statistics.mean(
                                r["complete_evidence_at_5"] for r in answerable
                            ),
                            "abstention_accuracy": statistics.mean(
                                r["abstention_correct"] for r in unanswerable
                            ),
                            "answerable_abstention_rate": statistics.mean(
                                float(r["abstained"]) for r in answerable
                            ),
                            "confidence_intervals": {
                                **{
                                    key: bootstrap_interval([float(r[field]) for r in answerable])
                                    for key, field in metrics.items()
                                },
                                "abstention_accuracy": bootstrap_interval(
                                    [float(r["abstention_correct"]) for r in unanswerable]
                                ),
                            },
                            "p50_ms": percentile(times, 0.5),
                            "p95_ms": percentile(times, 0.95),
                            "citation_precision": None,
                            "citation_recall": None,
                            "unsupported_claim_rate": None,
                            "answer_correctness": None,
                            "input_tokens": 0,
                            "output_tokens": 0,
                            "estimated_cost_usd": 0,
                            "records": records,
                        }
                    )
        finally:
            database.close()
    # Source archives and the minimal backend image do not need Git installed.
    try:
        revision = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
            timeout=2,
        )
        commit = revision.stdout.strip() if revision.returncode == 0 else None
    except (OSError, subprocess.TimeoutExpired):
        commit = None
    return {
        "created_at": time.time(),
        "dataset": "northstar-retrieval-challenge-v2",
        "dataset_sha256": hashlib.sha256(fixture_path.read_bytes()).hexdigest(),
        "corpus_sha256": hashlib.sha256(
            b"".join(
                path.name.encode() + path.read_bytes()
                for path in sorted((ROOT / "evals/corpus").glob("*.md"))
            )
        ).hexdigest(),
        "config_sha256": hashlib.sha256(config_bytes).hexdigest(),
        "git_commit": commit,
        "seed": 0,
        "database_profile": "isolated-sqlite",
        "python": sys.version.split()[0],
        "platform": platform.platform(),
        "processor": platform.processor(),
        "embedding": settings.embedding_id,
        "reranker": settings.reranker,
        "reranker_model": (
            settings.reranker_model + "@" + settings.reranker_revision
            if settings.reranker == "cross-encoder"
            else "overlap-v1"
        ),
        "threads": {key: os.environ.get(key) for key in ("OMP_NUM_THREADS", "MKL_NUM_THREADS")},
        "packages": {
            name: importlib.metadata.version(name)
            for name in ("sqlalchemy", "pydantic", "pypdfium2", "pillow")
        },
        "provider": "extractive",
        "note": (
            "Forty authored synthetic cases (12 direct, 12 paraphrase, "
            "8 multi-document, 8 unanswerable) with 27 documents. "
            "Not a general RAG quality benchmark. "
            "Recall and MRR exclude unanswerable cases; abstention accuracy "
            "uses only unanswerable cases. Confidence intervals: 2,000 "
            "question-level percentile bootstrap samples, 95%, seed 0; "
            "these describe only this fixture set. Reference-text match is "
            "not human answer correctness. Citation entailment metrics "
            "require manual labels and remain unmeasured."
        ),
        "runs": runs,
    }
