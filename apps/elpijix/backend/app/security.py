"""JWT sessions plus bcrypt password hashing and role guards."""

from __future__ import annotations

import hmac
from datetime import datetime, timedelta, timezone
from typing import Annotated

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import APIKeyHeader, HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import ROLES, User

bearer_scheme = HTTPBearer(auto_error=False)
api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


def hash_password(password: str) -> str:
    raw = password.encode("utf-8")[:72]
    return bcrypt.hashpw(raw, bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8")[:72], hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def create_access_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "role": user.role,
        "email": user.email,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.jwt_expire_minutes)).timestamp()),
        "iss": "elpijix",
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
            issuer="elpijix",
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sesi sudah berakhir. Silakan masuk kembali.",
        ) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token sesi tidak valid.",
        ) from exc


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Butuh sesi masuk untuk melanjutkan.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = decode_token(credentials.credentials)
    try:
        user_id = int(payload.get("sub", "0"))
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=401, detail="Token sesi tidak valid.") from exc
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Akun tidak ditemukan.")
    if user.role not in ROLES:
        raise HTTPException(status_code=403, detail="Peran akun tidak dikenali.")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
DbSession = Annotated[Session, Depends(get_db)]


def require_roles(*roles: str):
    def guard(user: CurrentUser) -> User:
        if user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Peran akun ini tidak memiliki akses untuk tindakan tersebut.",
            )
        return user

    return guard


AdminUser = Annotated[User, Depends(require_roles("admin"))]
OperatorUser = Annotated[User, Depends(require_roles("admin", "petugas"))]


def require_profit_access(
    api_key: Annotated[str | None, Depends(api_key_header)],
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    """Allow only the dedicated API key or an admin/petugas JWT session.

    The key is compared in constant time and never echoed back or logged.
    """
    expected = settings.profit_prediction_api_key
    if api_key is not None:
        if not expected:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="API key prediksi profit/rugi belum dikonfigurasi di server.",
            )
        if not hmac.compare_digest(api_key.encode("utf-8"), expected.encode("utf-8")):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="API key tidak valid.",
                headers={"WWW-Authenticate": "X-API-Key"},
            )
        return
    if credentials is not None and credentials.credentials:
        user = get_current_user(credentials, db)
        if user.role not in {"admin", "petugas"}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Prediksi profit/rugi hanya untuk admin dan petugas.",
            )
        return
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Butuh header X-API-Key atau sesi operator.",
        headers={"WWW-Authenticate": "X-API-Key, Bearer"},
    )


def require_bookkeeping_access(
    api_key: Annotated[str | None, Depends(api_key_header)],
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> User | None:
    """Allow the bookkeeping API key or an admin JWT; return the admin actor (or None for key).

    Warga/petugas sessions cannot download the Excel ledger. The key is compared
    in constant time and never echoed back or logged.
    """
    expected = settings.bookkeeping_api_key
    if api_key is not None:
        if not expected:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="API key pembukuan Excel belum dikonfigurasi di server.",
            )
        if not hmac.compare_digest(api_key.encode("utf-8"), expected.encode("utf-8")):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="API key tidak valid.",
                headers={"WWW-Authenticate": "X-API-Key"},
            )
        return None
    if credentials is not None and credentials.credentials:
        user = get_current_user(credentials, db)
        if user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Unduhan pembukuan Excel hanya untuk admin.",
            )
        return user
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Butuh header X-API-Key atau sesi admin.",
        headers={"WWW-Authenticate": "X-API-Key, Bearer"},
    )
