from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import CategoryBudget, User
from ..schemas import (
    LoginRequest,
    PreferencesUpdate,
    RegisterRequest,
    TokenResponse,
    UserOut,
)
from ..security import create_access_token, hash_password, verify_password
from ..seed import seed_database
from ..services.audit import log_audit

router = APIRouter(prefix="/api/auth", tags=["auth"])

DEFAULT_BUDGETS: dict[str, float] = {
    "Makanan & Minuman": 2_000_000,
    "Transportasi": 700_000,
    "Belanja": 1_000_000,
    "Tagihan & Utilitas": 1_000_000,
    "Hiburan": 500_000,
    "Kesehatan": 400_000,
}


def _token_response(user: User) -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(user.id),
        user=UserOut.model_validate(user),
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    email = payload.email.lower().strip()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail="Email sudah terdaftar.")

    user = User(
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        currency="IDR",
        monthly_income_target=0,
        monthly_expense_limit=0,
        preferred_nav_style="liquid_glass",
        is_demo=False,
    )
    db.add(user)
    db.flush()

    for category, limit in DEFAULT_BUDGETS.items():
        db.add(
            CategoryBudget(
                user_id=user.id,
                category=category,
                monthly_limit=limit,
                alert_threshold_pct=80,
            )
        )

    log_audit(db, user.id, "REGISTER", "User", user.id, {"email": user.email})
    db.commit()
    db.refresh(user)
    return _token_response(user)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    email = payload.email.lower().strip()
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email atau password salah.",
        )
    return _token_response(user)


@router.post("/demo-login", response_model=TokenResponse)
def demo_login(db: Session = Depends(get_db)) -> TokenResponse:
    user = db.scalar(select(User).where(User.email == settings.demo_email))
    if user is None:
        seed_database(db)
        user = db.scalar(select(User).where(User.email == settings.demo_email))
    if user is None:
        raise HTTPException(
            status_code=500, detail="Profil demo gagal dibuat. Periksa log backend."
        )
    log_audit(db, user.id, "DEMO_LOGIN", "User", user.id)
    db.commit()
    return _token_response(user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(user)


@router.patch("/preferences", response_model=UserOut)
def update_preferences(
    payload: PreferencesUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    changes: dict[str, object] = {}
    if payload.name is not None:
        user.name = payload.name.strip()
        changes["name"] = user.name
    if payload.currency is not None:
        user.currency = payload.currency.upper()
        changes["currency"] = user.currency
    if payload.monthly_income_target is not None:
        user.monthly_income_target = payload.monthly_income_target
        changes["monthly_income_target"] = user.monthly_income_target
    if payload.monthly_expense_limit is not None:
        user.monthly_expense_limit = payload.monthly_expense_limit
        changes["monthly_expense_limit"] = user.monthly_expense_limit
    if payload.preferred_nav_style is not None:
        user.preferred_nav_style = payload.preferred_nav_style
        changes["preferred_nav_style"] = user.preferred_nav_style

    log_audit(db, user.id, "UPDATE_PREFERENCES", "User", user.id, changes)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)
