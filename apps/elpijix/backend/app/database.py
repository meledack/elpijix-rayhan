"""SQLAlchemy 2.0 engine, SQLite WAL pragmas, and session management."""

from __future__ import annotations

from collections.abc import Generator
from datetime import datetime, timezone

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    """Root for ORM metadata shared by every ELPIJI-X model."""


connect_args = {"check_same_thread": False, "timeout": 30}
engine = create_engine(
    settings.database_url,
    connect_args=connect_args if settings.database_url.startswith("sqlite") else {},
    pool_pre_ping=True,
    future=True,
)


@event.listens_for(engine, "connect")
def _configure_sqlite(dbapi_connection, _connection_record) -> None:  # pragma: no cover - driver hook
    if not settings.database_url.startswith("sqlite"):
        return
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL;")
    cursor.execute("PRAGMA foreign_keys=ON;")
    cursor.execute("PRAGMA synchronous=NORMAL;")
    cursor.execute("PRAGMA busy_timeout=30000;")
    cursor.execute("PRAGMA temp_store=MEMORY;")
    cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from . import models  # noqa: F401  (register metadata)

    Base.metadata.create_all(bind=engine)
    _migrate_sqlite_additive()


_SQLITE_ADDITIVE_COLUMNS: dict[str, dict[str, str]] = {
    "cylinder_stocks": {
        "latitude": "FLOAT",
        "longitude": "FLOAT",
    },
    "cylinder_orders": {
        "destination_lat": "FLOAT",
        "destination_lon": "FLOAT",
        "courier_id": "INTEGER",
        "courier_name": "VARCHAR(190) NOT NULL DEFAULT ''",
        "courier_lat": "FLOAT",
        "courier_lon": "FLOAT",
        "courier_accuracy_m": "FLOAT",
        "courier_located_at": "DATETIME",
        "dispatched_at": "DATETIME",
    },
}


def _migrate_sqlite_additive() -> None:
    """Tambah kolom pelacakan pengantaran pada database SQLite yang sudah ada."""
    if engine.dialect.name != "sqlite":
        return
    from .geo import PANGKALAN_GEO

    with engine.begin() as connection:
        for table, columns in _SQLITE_ADDITIVE_COLUMNS.items():
            existing = {
                row[1]
                for row in connection.exec_driver_sql(f'PRAGMA table_info("{table}")').fetchall()
            }
            if not existing:
                continue
            for column, ddl in columns.items():
                if column not in existing:
                    connection.exec_driver_sql(f'ALTER TABLE "{table}" ADD COLUMN "{column}" {ddl}')
        for name, (latitude, longitude) in PANGKALAN_GEO.items():
            connection.exec_driver_sql(
                "UPDATE cylinder_stocks SET latitude = ?, longitude = ? "
                "WHERE pangkalan_name = ? AND (latitude IS NULL OR longitude IS NULL)",
                (latitude, longitude, name),
            )


def utcnow() -> datetime:
    return datetime.now(timezone.utc)
