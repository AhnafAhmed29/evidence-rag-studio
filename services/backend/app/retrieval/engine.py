"""Production retrieval interface shared by the web app and evaluation CLI."""

import hashlib
import math
import re
from collections import Counter
from functools import lru_cache
from typing import Any, Literal, cast

from pgvector.sqlalchemy import Vector
from sqlalchemy import func, literal_column, select
from sqlalchemy.orm import Session, load_only

from app.core.config import Settings
from app.db.models import Document, DocumentVersion, Page, Passage
from app.retrieval.cache import CorpusCache, IndexedPassage
from app.retrieval.config import retrieval_config

Mode = Literal["lexical", "vector", "hybrid", "hybrid_rerank"]
STOP = frozenset(
    [
        "a",
        "an",
        "the",
        "and",
        "or",
        "to",
        "of",
        "in",
        "on",
        "is",
        "are",
        "was",
        "were",
        "be",
        "for",
        "with",
        "what",
        "which",
        "how",
        "does",
        "do",
    ]
)


def tokens(text: str) -> list[str]:
    return [x for x in re.findall(r"[^\W_]+", text.casefold()) if x not in STOP and len(x) > 1]


def hashing_embedding(text: str) -> list[float]:
    vector = [0.0] * 384
    for term, count in Counter(tokens(text)).items():
        hashed = hashlib.sha256(term.encode()).digest()
        index = int.from_bytes(hashed[:4], "big") % 384
        vector[index] += (1 if hashed[4] & 1 else -1) * (1 + math.log(count))
    norm = math.sqrt(sum(x * x for x in vector)) or 1
    return [x / norm for x in vector]


@lru_cache(maxsize=2)
def semantic_model(name: str, revision: str = "main") -> Any:
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(name, revision=revision)


@lru_cache(maxsize=1)
def cross_encoder(name: str, revision: str = "main") -> Any:
    from sentence_transformers import CrossEncoder

    return CrossEncoder(name, revision=revision)


def embed(texts: list[str], settings: Settings) -> list[list[float]]:
    if settings.embedding == "hashing":
        return [hashing_embedding(text) for text in texts]
    values = semantic_model(settings.embedding_model, settings.embedding_revision).encode(
        texts,
        normalize_embeddings=True,
        show_progress_bar=False,
    )
    result = cast(list[list[float]], values.tolist())
    if len(result) != len(texts) or any(
        len(row) != settings.embedding_dimensions for row in result
    ):
        raise ValueError(
            f"The embedding model must produce {settings.embedding_dimensions}-dimensional vectors."
        )
    if any(not math.isfinite(value) for row in result for value in row):
        raise ValueError("The embedding model produced non-finite values.")
    return result


def lexical_scores(
    query: str, passages: list[IndexedPassage], statistics: list[dict[str, Any]]
) -> dict[str, float]:
    terms = tokens(query)
    count = sum(s["count"] for s in statistics)
    average = sum(s["total"] for s in statistics) / max(1, count)
    frequencies = {term: sum(s["df"].get(term, 0) for s in statistics) for term in set(terms)}
    scores = {}
    for passage in passages:
        length = sum(passage.terms.values())
        score = 0.0
        for term in terms:
            frequency = passage.terms.get(term, 0)
            if not frequency:
                continue
            matches = frequencies[term]
            idf = math.log(1 + (count - matches + 0.5) / (matches + 0.5))
            score += (
                idf * frequency * 2.2 / (frequency + 1.2 * (0.25 + 0.75 * length / max(1, average)))
            )
        if score > 0:
            scores[passage.id] = score
    return scores


def rrf(lists: list[list[str]], constant: int = 60) -> list[tuple[str, float]]:
    scores: dict[str, float] = {}
    for ranking in lists:
        for index, key in enumerate(ranking):
            scores[key] = scores.get(key, 0) + 1 / (constant + index + 1)
    return sorted(scores.items(), key=lambda item: (-item[1], item[0]))


def retrieve(
    session: Session,
    owner: str,
    question: str,
    document_ids: list[str],
    mode: Mode,
    settings: Settings,
    limit: int = 8,
) -> list[dict[str, Any]]:
    if not tokens(question):
        return []
    config = retrieval_config()
    version_rows = list(
        session.scalars(
            select(DocumentVersion).where(
                DocumentVersion.owner_id == owner,
                DocumentVersion.state == "ready",
                DocumentVersion.document_id.in_(document_ids),
            )
        )
    )
    versions = [v.id for v in version_rows]
    if not versions:
        return []
    filters = (Passage.owner_id == owner, Passage.version_id.in_(versions))
    changed = session.scalar(
        select(Passage.id).where(*filters, Passage.embedding_id != settings.embedding_id).limit(1)
    )
    if changed:
        raise ValueError("The embedding configuration changed. Reindex the selected documents.")
    query_vector = embed([question], settings)[0] if mode != "lexical" else []
    lexical: dict[str, float] = {}
    vectors: dict[str, float] = {}
    postgres = session.bind is not None and session.bind.dialect.name == "postgresql"
    if postgres:
        # PostgreSQL ranks in the database. No corpus text or stored vectors are materialized.
        if mode != "vector":
            english: Any = literal_column("'english'")
            expression = func.to_tsvector(english, Passage.text)
            search = func.websearch_to_tsquery(english, question)
            sql_score = func.ts_rank_cd(expression, search)
            lexical = {
                key: float(value)
                for key, value in session.execute(
                    select(Passage.id, sql_score)
                    .where(*filters, expression.op("@@")(search))
                    .order_by(sql_score.desc(), Passage.id)
                    .limit(config.candidate_limit)
                )
            }
        if mode != "lexical":
            distance = Passage.embedding.cast(
                Vector(settings.embedding_dimensions)
            ).cosine_distance(query_vector)
            vectors = {
                key: 1 - float(value)
                for key, value in session.execute(
                    select(Passage.id, distance)
                    .where(
                        *filters,
                        func.vector_dims(Passage.embedding) == settings.embedding_dimensions,
                    )
                    .order_by(distance, Passage.id)
                    .limit(config.candidate_limit)
                )
                if math.isfinite(float(value))
            }
        passages: list[Any] = []
    else:
        cache: CorpusCache = session.info.get("retrieval_cache") or CorpusCache()
        passages = []
        for version in version_rows:

            def load(version_id: str = version.id) -> tuple[IndexedPassage, ...]:
                return tuple(
                    IndexedPassage(
                        p.id,
                        p.version_id,
                        p.page_id,
                        p.text,
                        p.embedding_id,
                        tuple(p.embedding),
                        p.term_counts,
                    )
                    for p in session.scalars(
                        select(Passage).where(
                            Passage.owner_id == owner, Passage.version_id == version_id
                        )
                    )
                )

            passages.extend(cache.get((owner, version.id, version.index_revision), load))
        if mode != "vector":
            lexical = lexical_scores(question, passages, [v.lexical_stats for v in version_rows])
        if mode != "lexical":
            vectors = {
                p.id: sum(float(a) * b for a, b in zip(p.embedding, query_vector, strict=True))
                for p in passages
            }
    lexical_rank = sorted(lexical, key=lambda key: (-lexical[key], key))[: config.candidate_limit]
    vector_rank = sorted(vectors, key=lambda key: (-vectors[key], key))[: config.candidate_limit]
    if mode == "lexical":
        ranking = [(key, lexical[key]) for key in lexical_rank]
    elif mode == "vector":
        ranking = [(key, vectors[key]) for key in vector_rank]
    else:
        ranking = rrf([lexical_rank, vector_rank], config.rrf_constant)
    if postgres:
        shortlist_ids = [
            key for key, _ in ranking[: config.rerank_limit if mode == "hybrid_rerank" else limit]
        ]
        passages = list(
            session.scalars(
                select(Passage)
                .options(load_only(Passage.id, Passage.version_id, Passage.page_id, Passage.text))
                .where(*filters, Passage.id.in_(shortlist_ids))
            )
        )
    lookup = {p.id: p for p in passages}
    rerank_scores: dict[str, float] = {}
    if mode == "hybrid_rerank" and ranking:
        shortlist = ranking[: config.rerank_limit]
        if settings.reranker == "cross-encoder":
            scores = cross_encoder(settings.reranker_model, settings.reranker_revision).predict(
                [(question, lookup[key].text) for key, _ in shortlist],
            )
            rerank_scores = {
                key: float(score) for (key, _), score in zip(shortlist, scores, strict=True)
            }
        else:
            query_terms = set(tokens(question))
            rerank_scores = {
                key: len(query_terms & set(tokens(lookup[key].text))) / max(1, len(query_terms))
                for key, _ in shortlist
            }
        if any(not math.isfinite(value) for value in rerank_scores.values()):
            raise ValueError("The reranker produced non-finite scores.")
        ranking = sorted(shortlist, key=lambda item: (-rerank_scores[item[0]], -item[1], item[0]))
    output: list[dict[str, Any]] = []
    for key, score in ranking[:limit]:
        passage = lookup[key]
        page = session.get(Page, passage.page_id)
        source_version = session.get(DocumentVersion, passage.version_id)
        if page is None or source_version is None:
            continue
        document = session.get(Document, source_version.document_id)
        if document is None:
            continue
        output.append(
            {
                "passage_id": key,
                "document_id": document.id,
                "document_name": document.name,
                "version_id": source_version.id,
                "page": page.number,
                "text": passage.text,
                "provenance": page.provenance,
                "score": round(score, 6),
                "lexical_rank": lexical_rank.index(key) + 1 if key in lexical_rank else None,
                "vector_rank": vector_rank.index(key) + 1 if key in vector_rank else None,
                "lexical_score": lexical.get(key),
                "vector_score": vectors.get(key),
                "rerank_score": rerank_scores.get(key),
            }
        )
    return output
