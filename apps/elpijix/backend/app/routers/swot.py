"""SWOT analysis endpoint derived from live operational and ML data."""

from __future__ import annotations

from fastapi import APIRouter

from ..schemas import SwotResponse
from ..security import DbSession, OperatorUser
from ..services.swot import build_swot

router = APIRouter(prefix="/swot", tags=["SWOT Analysis"])


@router.get("", response_model=SwotResponse)
@router.get("/", response_model=SwotResponse, include_in_schema=False)
def swot_analysis(user: OperatorUser, db: DbSession) -> SwotResponse:
    return SwotResponse.model_validate(build_swot(db))
