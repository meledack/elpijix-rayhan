"""LISA streaming chat, history, role-aware prompts, and session controls."""

from __future__ import annotations

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from ..models import ChatMessage
from ..schemas import ChatMessageOut, ChatRequest
from ..security import CurrentUser, DbSession
from ..services.chat import history_for_user, stream_chat

router = APIRouter(prefix="/chat", tags=["LISA AI"])


PROMPTS = {
    "warga": [
        "Cek stok gas melon 3kg terdekat & pesan 1 tabung",
        "Berapa sisa kuota subsidi bulan ini?",
        "Ringkasan pembelian gas bulan ini",
    ],
    "petugas": [
        "Catat penjualan 15 tabung melon 300rb QRIS dan beli seal karet 25rb",
        "Tandai pesanan warga Budi selesai diantar",
        "Cek stok Bright Gas 5.5 kg",
    ],
    "admin": [
        "Pelajari struktur database: daftar tabel dan jumlah baris",
        "Jelaskan struktur tabel users",
        "Hitung jumlah transaksi dan total amount per kategori",
        "Audit pengeluaran operasional & cek anomali penimbunan minggu ini",
        "Prediksi kebutuhan stok LPG 3kg minggu depan",
        "Ringkasan pemasukan, pengeluaran, dan kategori terbesar bulan ini",
    ],
}


@router.post("/stream")
def chat_stream(payload: ChatRequest, db: DbSession, user: CurrentUser) -> StreamingResponse:
    return StreamingResponse(
        stream_chat(db, user, payload.message, payload.session_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


@router.post("/stream/", include_in_schema=False)
def chat_stream_slash(payload: ChatRequest, db: DbSession, user: CurrentUser) -> StreamingResponse:
    return chat_stream(payload, db, user)


@router.get("/history", response_model=list[ChatMessageOut])
def history(
    user: CurrentUser,
    db: DbSession,
    session_id: str = Query(default="lisa-main", min_length=3, max_length=64),
    limit: int = Query(default=100, ge=1, le=500),
) -> list[ChatMessageOut]:
    rows = history_for_user(db, user, session_id, limit)
    return [ChatMessageOut.model_validate(row) for row in rows]


@router.get("/prompts", response_model=list[str])
def prompts(user: CurrentUser) -> list[str]:
    return PROMPTS[user.role]


@router.delete("/history", status_code=204)
def clear_history(user: CurrentUser, db: DbSession, session_id: str = Query(default="lisa-main")) -> None:
    rows = db.execute(
        select(ChatMessage).where(ChatMessage.user_id == user.id, ChatMessage.session_id == session_id)
    ).scalars().all()
    for row in rows:
        db.delete(row)
    db.commit()
