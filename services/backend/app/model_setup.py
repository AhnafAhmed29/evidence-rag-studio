"""Download and validate the optional local semantic models."""

from app.core.config import Settings
from app.retrieval.engine import cross_encoder, embed

settings = Settings()
if settings.embedding != "sentence-transformers":
    raise SystemExit("Set ERS_EMBEDDING=sentence-transformers in .env before warming models.")
vectors = embed(["A model initialization check."], settings)
print(f"Embedding model ready: {settings.embedding_id}; dimensions={len(vectors[0])}")
if settings.reranker == "cross-encoder":
    cross_encoder(settings.reranker_model, settings.reranker_revision).predict(
        [("A question", "A source passage")]
    )
    print(f"Reranker ready: {settings.reranker_model}")
