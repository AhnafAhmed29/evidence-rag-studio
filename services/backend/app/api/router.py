"""Versioned API router."""

from fastapi import APIRouter

from app.api.routes import answers, auth, documents, evaluations, health

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(documents.router)
api_router.include_router(answers.router)
api_router.include_router(evaluations.router)
