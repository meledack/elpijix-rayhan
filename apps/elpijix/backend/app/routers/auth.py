"""Authentication, registration, demo roles, and user preferences."""

from __future__ import annotations

import re
import secrets
from typing import Literal

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..config import settings
from ..models import ROLES, User
from ..schemas import (
    BridgeLogin,
    DemoLogin,
    PreferencesUpdate,
    ProfileUpdate,
    TokenResponse,
    UserLogin,
    UserOut,
    UserRegister,
)
from ..security import (
    CurrentUser,
    DbSession,
    create_access_token,
    hash_password,
    verify_password,
)
from ..seed import seed_if_empty
from ..services.common import log_action
from ..services.v12_bridge import verify_bridge_token

router = APIRouter(prefix="/auth", tags=["Auth"])


def _initials(name: str) -> str:
    parts = [part for part in re.split(r"\s+", name.strip()) if part]
    if not parts:
        return "EX"
    return "".join(part[0] for part in parts[:2]).upper()[:4]


def _user_out(user: User) -> UserOut:
    return UserOut.model_validate(user)


def _token_response(user: User) -> TokenResponse:
    return TokenResponse(access_token=create_access_token(user), user=_user_out(user))


DEMO_EMAILS = {
    "admin": "admin@elpijix.id",
    "petugas": "petugas@elpijix.id",
    "warga": "warga@elpijix.id",
}


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: DbSession) -> TokenResponse:
    email = payload.email.strip().lower()
    if db.execute(select(User).where(User.email == email)).scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Email sudah terdaftar.")
    user = User(
        full_name=payload.full_name.strip(),
        email=email,
        hashed_password=hash_password(payload.password),
        role="warga",
        organization_name=payload.organization_name.strip() or "Rumah Tangga",
        avatar_initials=_initials(payload.full_name),
        monthly_income_target=0.0,
        monthly_expense_limit=0.0,
        monthly_subsidy_quota=4,
        preferred_nav_style="floating_button",
    )
    db.add(user)
    db.flush()
    log_action(db, user, "auth.register", "user", user.id, {"email": user.email, "role": user.role})
    db.commit()
    db.refresh(user)
    return _token_response(user)


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, db: DbSession) -> TokenResponse:
    """Login tunggal untuk semua peran; peran akun dikenali otomatis dari database."""
    email = payload.email.strip().lower()
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Email atau password salah.")
    log_action(db, user, "auth.login", "user", user.id, {"role": user.role})
    db.commit()
    return _token_response(user)


@router.post("/bridge", response_model=TokenResponse)
def bridge_login(payload: BridgeLogin, db: DbSession) -> TokenResponse:
    """Login SSO dari sesi Laravel melalui token HMAC short-lived (tanpa password)."""
    try:
        claims = verify_bridge_token(payload.token)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    email = claims["email"]
    role = claims["role"]
    name = claims["name"]
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        display_name = name or email.split("@", 1)[0]
        user = User(
            full_name=display_name,
            email=email,
            hashed_password=hash_password(secrets.token_urlsafe(48)),
            role=role,
            organization_name="Rumah Tangga" if role == "warga" else "Pangkalan LPG",
            avatar_initials=_initials(display_name),
            monthly_income_target=0.0,
            monthly_expense_limit=0.0,
            monthly_subsidy_quota=4 if role == "warga" else 0,
            preferred_nav_style="floating_button",
        )
        db.add(user)
        db.flush()
    else:
        if name and user.full_name != name:
            user.full_name = name
            user.avatar_initials = _initials(name)
        if user.role != role:
            user.role = role
    log_action(db, user, "auth.bridge", "user", user.id, {"role": user.role, "email": user.email})
    db.commit()
    db.refresh(user)
    return _token_response(user)


def _demo_for_role(role: str, db: DbSession) -> TokenResponse:
    if role not in ROLES:
        raise HTTPException(status_code=422, detail="Peran tidak dikenali.")
    if not settings.demo_login_enabled:
        raise HTTPException(
            status_code=403,
            detail=(
                "Login demo tanpa kredensial dinonaktifkan. "
                "Masuk dengan email dan password akun terdaftar."
            ),
        )
    seed_if_empty(db)
    user = db.execute(select(User).where(User.email == DEMO_EMAILS[role])).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="Akun demo belum disiapkan.")
    log_action(db, user, "auth.demo", "user", user.id, {"role": role})
    db.commit()
    return _token_response(user)


@router.post("/demo/{role}", response_model=TokenResponse)
def demo_path(
    role: Literal["admin", "petugas", "warga"],
    db: DbSession,
) -> TokenResponse:
    return _demo_for_role(role, db)


@router.post("/demo-login", response_model=TokenResponse)
def demo_login(payload: DemoLogin, db: DbSession) -> TokenResponse:
    return _demo_for_role(payload.role, db)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> UserOut:
    return _user_out(user)


@router.patch("/preferences", response_model=UserOut)
def preferences(payload: PreferencesUpdate, db: DbSession, user: CurrentUser) -> UserOut:
    user.preferred_nav_style = payload.preferred_nav_style
    log_action(db, user, "preference.nav_style", "user", user.id, {"nav_style": user.preferred_nav_style})
    db.commit()
    db.refresh(user)
    return _user_out(user)


@router.patch("/profile", response_model=UserOut)
def profile(payload: ProfileUpdate, db: DbSession, user: CurrentUser) -> UserOut:
    fields = payload.model_fields_set
    if "full_name" in fields and payload.full_name:
        user.full_name = payload.full_name.strip()
        user.avatar_initials = _initials(user.full_name)
    if "organization_name" in fields and payload.organization_name is not None:
        user.organization_name = payload.organization_name.strip()
    if "monthly_income_target" in fields and payload.monthly_income_target is not None:
        user.monthly_income_target = payload.monthly_income_target
    if "monthly_expense_limit" in fields and payload.monthly_expense_limit is not None:
        user.monthly_expense_limit = payload.monthly_expense_limit
    if "monthly_subsidy_quota" in fields and payload.monthly_subsidy_quota is not None:
        user.monthly_subsidy_quota = payload.monthly_subsidy_quota
    log_action(db, user, "profile.update", "user", user.id, {"fields": sorted(fields)})
    db.commit()
    db.refresh(user)
    return _user_out(user)
