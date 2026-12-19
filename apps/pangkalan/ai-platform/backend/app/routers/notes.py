from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Note, User
from ..schemas import NoteCreate, NoteOut, NoteUpdate
from ..services.audit import log_audit

router = APIRouter(prefix="/api/notes", tags=["notes"])


def _get_note(db: Session, user_id: int, note_id: int) -> Note:
    note = db.scalar(select(Note).where(Note.id == note_id, Note.user_id == user_id))
    if note is None:
        raise HTTPException(status_code=404, detail="Catatan tidak ditemukan.")
    return note


def _note_out(note: Note) -> NoteOut:
    content_json = None
    if note.content_json:
        try:
            parsed = json.loads(note.content_json)
            content_json = parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            content_json = None
    return NoteOut(
        id=note.id,
        title=note.title,
        content_html=note.content_html,
        content_json=content_json,
        tags=note.tags,
        is_pinned=note.is_pinned,
        created_at=note.created_at,
        updated_at=note.updated_at,
    )


@router.get("", response_model=list[NoteOut])
def list_notes(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[NoteOut]:
    rows = db.scalars(
        select(Note)
        .where(Note.user_id == user.id)
        .order_by(Note.is_pinned.desc(), Note.updated_at.desc())
    ).all()
    return [_note_out(row) for row in rows]


@router.post("", response_model=NoteOut, status_code=status.HTTP_201_CREATED)
def create_note(
    payload: NoteCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NoteOut:
    note = Note(
        user_id=user.id,
        title=payload.title.strip(),
        content_html=payload.content_html,
        content_json=json.dumps(payload.content_json, ensure_ascii=False)
        if payload.content_json is not None
        else None,
        tags=payload.tags.strip() if payload.tags else None,
        is_pinned=payload.is_pinned,
    )
    db.add(note)
    db.flush()
    log_audit(
        db,
        user.id,
        "CREATE_NOTE",
        "Note",
        note.id,
        {"title": note.title, "tags": note.tags},
    )
    db.commit()
    db.refresh(note)
    return _note_out(note)


@router.put("/{note_id}", response_model=NoteOut)
@router.patch("/{note_id}", response_model=NoteOut)
def update_note(
    note_id: int,
    payload: NoteUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NoteOut:
    note = _get_note(db, user.id, note_id)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "content_json":
            note.content_json = (
                json.dumps(value, ensure_ascii=False) if value is not None else None
            )
        elif field == "tags":
            note.tags = value.strip() if value else None
        elif value is not None:
            setattr(note, field, value.strip() if field == "title" and value else value)
    log_audit(
        db,
        user.id,
        "UPDATE_NOTE",
        "Note",
        note.id,
        {"title": note.title, "fields": list(updates.keys())},
    )
    db.commit()
    db.refresh(note)
    return _note_out(note)


@router.delete("/{note_id}")
def delete_note(
    note_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    note = _get_note(db, user.id, note_id)
    log_audit(
        db,
        user.id,
        "DELETE_NOTE",
        "Note",
        note.id,
        {"title": note.title},
    )
    db.delete(note)
    db.commit()
    return {"deleted": 1, "id": note_id}
