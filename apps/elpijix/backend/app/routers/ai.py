"""Spec-compliant `/api/ai` surface for LISA AI.

Thin aliases that reuse the existing chat router handlers and service so the
agent is reachable as both `/api/chat/*` (legacy) and `/api/ai/*` (documented
contract). The non-streaming `/api/ai/chat` aggregates the SSE stream into one
JSON envelope.
"""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from ..models import ChatMessage
from ..schemas import ChatMessageOut, ChatRequest
from ..security import CurrentUser, DbSession
from ..services.chat import history_for_user, stream_chat
from .chat import PROMPTS

router = APIRouter(prefix="/ai", tags=["LISA AI"])


@router.post("/chat/stream")
def ai_chat_stream(payload: ChatRequest, db: DbSession, user: CurrentUser) -> StreamingResponse:
    return StreamingResponse(
        stream_chat(db, user, payload.message, payload.session_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


@router.post("/chat")
async def ai_chat(payload: ChatRequest, db: DbSession, user: CurrentUser) -> dict[str, Any]:
    tokens: list[str] = []
    done: dict[str, Any] = {}
    tools: list[Any] = []
    emotion = "neutral"
    async for block in stream_chat(db, user, payload.message, payload.session_id):
        event, data = _parse_block(block)
        if event == "token":
            tokens.append(str(data.get("text", "")))
        elif event == "done":
            done = data
            emotion = str(data.get("emotion") or emotion)
            tools = list(data.get("tools") or [])
    return {
        "success": True,
        "message": "LISA selesai memproses permintaan.",
        "data": {
            "message_id": done.get("message_id"),
            "session_id": payload.session_id,
            "content": "".join(tokens),
            "intent_type": done.get("intent"),
            "emotion_state": emotion,
            "action_payload": done.get("action_payload"),
            "tools": tools,
        },
    }


@router.get("/history", response_model=list[ChatMessageOut])
def ai_history(
    user: CurrentUser,
    db: DbSession,
    session_id: str = Query(default="lisa-main", min_length=3, max_length=64),
    limit: int = Query(default=100, ge=1, le=500),
) -> list[ChatMessageOut]:
    rows = history_for_user(db, user, session_id, limit)
    return [ChatMessageOut.model_validate(row) for row in rows]


@router.get("/prompts", response_model=list[str])
def ai_prompts(user: CurrentUser) -> list[str]:
    return PROMPTS[user.role]


@router.delete("/history", status_code=204)
def ai_clear_history(
    user: CurrentUser, db: DbSession, session_id: str = Query(default="lisa-main")
) -> None:
    rows = db.execute(
        select(ChatMessage).where(ChatMessage.user_id == user.id, ChatMessage.session_id == session_id)
    ).scalars().all()
    for row in rows:
        db.delete(row)
    db.commit()


def _parse_block(block: str) -> tuple[str, dict[str, Any]]:
    event = "message"
    data: dict[str, Any] = {}
    for line in block.splitlines():
        if line.startswith("event:"):
            event = line[6:].strip()
        elif line.startswith("data:"):
            raw = line[5:].strip()
            try:
                parsed = json.loads(raw)
                data = parsed if isinstance(parsed, dict) else {"value": parsed}
            except json.JSONDecodeError:
                data = {"text": raw}
    return event, data
