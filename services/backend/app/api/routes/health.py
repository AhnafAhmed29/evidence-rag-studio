"""Process health routes."""

from typing import Annotated

from fastapi import APIRouter, Depends, status

from app import __version__
from app.core.config import Settings, get_settings
from app.schemas.health import LivenessResponse

router = APIRouter(prefix="/health", tags=["health"])


@router.get(
    "/live",
    response_model=LivenessResponse,
    status_code=status.HTTP_200_OK,
    summary="Check whether the API process is alive",
)
def liveness(settings: Annotated[Settings, Depends(get_settings)]) -> LivenessResponse:
    """Return process availability without probing future dependencies."""

    return LivenessResponse(service=settings.service_name, version=__version__)
