from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import CategoryBudget, ChatMessage, SavingsGoal, Transaction, User, utcnow
from ..schemas import (
    ChatHistoryResponse,
    ChatMessageOut,
    ChatRequest,
    ChatResponse,
    SuggestionsResponse,
)
from ..security import decode_access_token
from ..services.common import month_bounds
from ..services.lisa_agent import (
    SUGGESTIONS,
    ask_lisa,
    chat_history,
    clear_history,
    stream_lisa,
)

router = APIRouter(prefix="/api/ai/chat", tags=["lisa-ai"])

STREAM_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


def _query_user(token: str | None, authorization: str | None, db: Session) -> User:
    raw = token
    if not raw and authorization and authorization.lower().startswith("bearer "):
        raw = authorization[7:].strip()
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token autentikasi tidak ditemukan.",
        )
    try:
        payload = decode_access_token(raw)
        user_id = int(payload.get("sub", "0"))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sesi kedaluwarsa atau token tidak valid.",
        ) from exc
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Akun tidak ditemukan.")
    return user


@router.post("", response_model=ChatResponse)
def chat(
    payload: ChatRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatResponse:
    result = ask_lisa(db, user, payload.message, payload.session_id)
    return ChatResponse(**result)


@router.post("/stream")
def chat_stream(
    payload: ChatRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    return StreamingResponse(
        stream_lisa(db, user, payload.message, payload.session_id),
        media_type="text/event-stream",
        headers=STREAM_HEADERS,
    )


@router.get("/stream")
def chat_stream_get(
    request: Request,
    message: str = Query(min_length=1, max_length=4000),
    session_id: str = Query(default="main", min_length=1, max_length=80),
    token: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """EventSource-compatible variant (EventSource cannot send headers)."""
    user = _query_user(token, request.headers.get("authorization"), db)
    return StreamingResponse(
        stream_lisa(db, user, message, session_id),
        media_type="text/event-stream",
        headers=STREAM_HEADERS,
    )


@router.get("/history", response_model=ChatHistoryResponse)
def history(
    session_id: str = Query(default="main", min_length=1, max_length=80),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatHistoryResponse:
    total = int(
        db.scalar(
            select(func.count(ChatMessage.id)).where(
                ChatMessage.user_id == user.id, ChatMessage.session_id == session_id
            )
        )
        or 0
    )
    messages = chat_history(db, user.id, session_id, limit=page * page_size)
    page_rows = messages[(page - 1) * page_size : page * page_size]
    return ChatHistoryResponse(
        session_id=session_id,
        messages=[ChatMessageOut.model_validate(row) for row in page_rows],
        total=total,
    )


@router.delete("/history")
def reset_history(
    session_id: str = Query(default="main", min_length=1, max_length=80),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    deleted = clear_history(db, user.id, session_id)
    return {"deleted": deleted, "session_id": session_id}


@router.get("/suggestions", response_model=SuggestionsResponse)
def suggestions(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> SuggestionsResponse:
    chips: list[str] = []
    start, end = month_bounds(utcnow())

    unreviewed = int(
        db.scalar(
            select(func.count(Transaction.id)).where(
                Transaction.user_id == user.id,
                Transaction.is_anomaly.is_(True),
                Transaction.is_reviewed.is_(False),
            )
        )
        or 0
    )
    if unreviewed:
        chips.append(f"Jelaskan {unreviewed} anomali terbaru")

    budgets = db.scalars(
        select(CategoryBudget).where(CategoryBudget.user_id == user.id)
    ).all()
    spent_rows = db.execute(
        select(Transaction.category, func.coalesce(func.sum(Transaction.amount), 0.0))
        .where(
            Transaction.user_id == user.id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start,
            Transaction.transaction_date < end,
        )
        .group_by(Transaction.category)
    ).all()
    spent = {row[0]: float(row[1] or 0.0) for row in spent_rows}
    for budget in budgets:
        used = spent.get(budget.category, 0.0)
        if budget.monthly_limit > 0 and used / budget.monthly_limit >= 0.8:
            chips.append(f"Berapa sisa budget {budget.category}?")
            break

    goals = db.scalars(
        select(SavingsGoal).where(SavingsGoal.user_id == user.id).limit(6)
    ).all()
    for goal in goals:
        if goal.target_amount > 0 and 0.85 <= goal.current_amount / goal.target_amount < 1:
            chips.append(f"Berapa lama lagi {goal.title} tercapai?")
            break

    chips.extend(SUGGESTIONS["general_chat"])
    deduped: list[str] = []
    for chip in chips:
        if chip not in deduped:
            deduped.append(chip)
    return SuggestionsResponse(suggestions=deduped[:8])
