"""Read-only, allowlisted database study helpers for LISA's admin mode.

LISA never accepts raw SQL and never touches the filesystem. Every table,
column, filter, and aggregate is validated against this fixed catalogue before
a parameterized SQLAlchemy query is built. Credential columns and internal
chat payloads are never selectable. Access control is enforced here and again
in the chat tool layer so a forged tool call cannot bypass the Admin boundary.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import Boolean, Date, DateTime, Float, Integer, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from sqlalchemy.sql.elements import ColumnElement

from ..models import (
    AuditLog,
    CategoryBudget,
    ChatMessage,
    CylinderOrder,
    CylinderStock,
    RecurringRule,
    SavingsGoal,
    Transaction,
    User,
)

MAX_QUERY_ROWS = 25
MAX_AGGREGATE_GROUPS = 50
MAX_FILTERS = 8
MAX_CELL_CHARS = 240
MAX_METRICS = 4


@dataclass(frozen=True)
class TableSpec:
    name: str
    model: type[Any]
    description: str
    columns: tuple[str, ...]
    restricted: tuple[str, ...]
    default_order: str


TABLE_SPECS: dict[str, TableSpec] = {
    "users": TableSpec(
        name="users",
        model=User,
        description="Akun pengguna (warga, petugas, admin) beserta profil, kuota, dan preferensi.",
        columns=(
            "id",
            "full_name",
            "email",
            "role",
            "organization_name",
            "nik_masked",
            "avatar_initials",
            "monthly_income_target",
            "monthly_expense_limit",
            "monthly_subsidy_quota",
            "used_subsidy_quota",
            "preferred_nav_style",
            "created_at",
        ),
        restricted=("hashed_password",),
        default_order="created_at",
    ),
    "transactions": TableSpec(
        name="transactions",
        model=Transaction,
        description="Buku besar pemasukan/pengeluaran LPG, kategori, dan hasil analisis ML.",
        columns=(
            "id",
            "user_id",
            "title",
            "amount",
            "type",
            "category",
            "cylinder_variant",
            "cylinder_qty",
            "payment_method",
            "counterparty_name",
            "notes",
            "tags",
            "is_anomaly",
            "is_anomaly_reviewed",
            "anomaly_score",
            "anomaly_reason",
            "ml_confidence",
            "source",
            "transaction_date",
            "created_at",
            "order_id",
        ),
        restricted=(),
        default_order="transaction_date",
    ),
    "cylinder_stocks": TableSpec(
        name="cylinder_stocks",
        model=CylinderStock,
        description="Stok tabung isi/kosong per varian dan pangkalan.",
        columns=(
            "id",
            "variant",
            "full_cylinders",
            "empty_cylinders",
            "max_capacity",
            "unit_price",
            "weight_kg",
            "short_label",
            "fill_percent",
            "theme_color",
            "pangkalan_name",
            "district",
            "address",
            "is_primary",
            "updated_at",
        ),
        restricted=(),
        default_order="updated_at",
    ),
    "cylinder_orders": TableSpec(
        name="cylinder_orders",
        model=CylinderOrder,
        description="Pesanan tabung warga beserta status pengantaran dan pembayaran.",
        columns=(
            "id",
            "order_code",
            "warga_id",
            "warga_name",
            "nik_verified",
            "stock_id",
            "cylinder_variant",
            "quantity",
            "total_price",
            "payment_method",
            "status",
            "delivery_address",
            "notes",
            "created_at",
            "updated_at",
            "completed_at",
        ),
        restricted=(),
        default_order="created_at",
    ),
    "savings_goals": TableSpec(
        name="savings_goals",
        model=SavingsGoal,
        description="Target tabungan keluarga/pangkalan beserta progres dan tenggat.",
        columns=("id", "user_id", "name", "target_amount", "current_amount", "deadline", "created_at"),
        restricted=(),
        default_order="created_at",
    ),
    "category_budgets": TableSpec(
        name="category_budgets",
        model=CategoryBudget,
        description="Anggaran bulanan per kategori pengeluaran.",
        columns=("id", "user_id", "category", "monthly_limit", "month", "status", "created_at"),
        restricted=(),
        default_order="created_at",
    ),
    "recurring_rules": TableSpec(
        name="recurring_rules",
        model=RecurringRule,
        description="Aturan transaksi berulang harian/mingguan/bulanan.",
        columns=(
            "id",
            "user_id",
            "title",
            "amount",
            "type",
            "category",
            "cylinder_variant",
            "cylinder_qty",
            "payment_method",
            "counterparty_name",
            "frequency",
            "next_due",
            "is_active",
            "last_run_at",
            "created_at",
        ),
        restricted=(),
        default_order="created_at",
    ),
    "chat_messages": TableSpec(
        name="chat_messages",
        model=ChatMessage,
        description="Metadata percakapan LISA per pengguna (isi pesan dan payload internal tidak diekspos).",
        columns=("id", "user_id", "session_id", "role", "intent_type", "emotion_state", "created_at"),
        restricted=("content", "action_payload"),
        default_order="created_at",
    ),
    "audit_logs": TableSpec(
        name="audit_logs",
        model=AuditLog,
        description="Jejak audit tindakan pengguna dan sistem.",
        columns=("id", "user_id", "action", "entity", "entity_id", "detail", "created_at"),
        restricted=(),
        default_order="created_at",
    ),
}

TABLE_ALIASES: dict[str, str] = {
    "user": "users",
    "pengguna": "users",
    "akun": "users",
    "transaksi": "transactions",
    "transaction": "transactions",
    "stok": "cylinder_stocks",
    "stock": "cylinder_stocks",
    "stocks": "cylinder_stocks",
    "pesanan": "cylinder_orders",
    "order": "cylinder_orders",
    "orders": "cylinder_orders",
    "goal": "savings_goals",
    "goals": "savings_goals",
    "target": "savings_goals",
    "budget": "category_budgets",
    "budgets": "category_budgets",
    "anggaran": "category_budgets",
    "recurring": "recurring_rules",
    "berulang": "recurring_rules",
    "chat": "chat_messages",
    "percakapan": "chat_messages",
    "audit_log": "audit_logs",
    "log_audit": "audit_logs",
}

COLUMN_ALIASES: dict[str, tuple[str, ...]] = {
    "nominal": ("amount", "total_price", "unit_price", "target_amount", "monthly_limit", "current_amount"),
    "nilai": ("amount", "total_price", "unit_price", "target_amount", "monthly_limit", "current_amount"),
    "kategori": ("category",),
    "category": ("category",),
    "tipe": ("type",),
    "jenis": ("type",),
    "peran": ("role",),
    "role": ("role",),
    "varian": ("cylinder_variant", "variant"),
    "variant": ("variant", "cylinder_variant"),
    "pangkalan": ("pangkalan_name", "organization_name"),
    "metode": ("payment_method",),
    "pembayaran": ("payment_method",),
    "nama": ("full_name", "name", "warga_name", "short_label"),
    "surel": ("email",),
    "email": ("email",),
    "jumlah": ("cylinder_qty", "quantity"),
    "qty": ("cylinder_qty", "quantity"),
    "harga": ("unit_price", "total_price", "amount"),
    "tanggal": ("created_at", "transaction_date", "updated_at", "deadline"),
    "dibuat": ("created_at",),
    "pengguna": ("user_id",),
    "user": ("user_id",),
}

FILTER_OPS = frozenset({"eq", "neq", "contains", "startswith", "endswith", "gt", "gte", "lt", "lte", "in", "is_null", "not_null"})
OP_ALIASES: dict[str, str] = {
    "=": "eq",
    "==": "eq",
    "!=": "neq",
    "<>": "neq",
    "like": "contains",
    "ilike": "contains",
    ">": "gt",
    ">=": "gte",
    "<": "lt",
    "<=": "lte",
    "in": "in",
    "isnull": "is_null",
    "is_null": "is_null",
    "notnull": "not_null",
    "not_null": "not_null",
}

NUMERIC_KINDS = frozenset({"integer", "number"})
COMPARABLE_KINDS = frozenset({"integer", "number", "date", "datetime", "text"})
AGGREGATE_OPS = frozenset({"count", "sum", "avg", "min", "max"})


def _validate_catalogue() -> None:
    for spec in TABLE_SPECS.values():
        table_columns = set(spec.model.__table__.columns.keys())
        unknown_safe = [name for name in spec.columns if name not in table_columns]
        unknown_restricted = [name for name in spec.restricted if name not in table_columns]
        overlap = set(spec.columns) & set(spec.restricted)
        if unknown_safe or unknown_restricted or overlap:
            raise RuntimeError(f"Katalog studi database tidak valid untuk tabel {spec.name}.")
        if spec.default_order not in spec.columns:
            raise RuntimeError(f"Urutan default tidak valid untuk tabel {spec.name}.")


_validate_catalogue()


def require_database_admin(user: User) -> None:
    if user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Fitur administrasi database hanya tersedia untuk peran Admin.",
        )


def _column_kind(column: Any) -> str:
    column_type = column.type
    if isinstance(column_type, Boolean):
        return "boolean"
    if isinstance(column_type, Integer):
        return "integer"
    if isinstance(column_type, Float):
        return "number"
    if isinstance(column_type, DateTime):
        return "datetime"
    if isinstance(column_type, Date):
        return "date"
    return "text"


def _column_map(spec: TableSpec) -> dict[str, Any]:
    table_columns = spec.model.__table__.columns
    return {name: table_columns[name] for name in spec.columns}


def _resolve_table(user: User, raw_table: Any) -> TableSpec:
    require_database_admin(user)
    key = str(raw_table or "").strip().lower()
    key = re.sub(r"^(?:tabel|table)\s+", "", key).replace(" ", "_")
    key = TABLE_ALIASES.get(key, key)
    spec = TABLE_SPECS.get(key)
    if spec is None:
        raise HTTPException(status_code=404, detail="Tabel tidak ditemukan dalam katalog studi database.")
    return spec


def _resolve_column(spec: TableSpec, raw_column: Any) -> str:
    raw = str(raw_column or "").strip().lower().replace(" ", "_")
    if not raw:
        raise HTTPException(status_code=422, detail="Nama kolom wajib diisi.")
    if raw in spec.columns or raw in spec.restricted:
        name = raw
    else:
        candidates = COLUMN_ALIASES.get(raw, (raw,))
        name = next((item for item in candidates if item in spec.columns or item in spec.restricted), raw)
    if name in spec.restricted:
        raise HTTPException(status_code=403, detail="Kolom tersebut bersifat rahasia dan tidak tersedia untuk studi database.")
    if name not in spec.columns:
        raise HTTPException(status_code=422, detail=f"Kolom tidak dikenali pada tabel {spec.name}.")
    return name


def _coerce_value(spec: TableSpec, column_name: str, value: Any) -> Any:
    column = _column_map(spec)[column_name]
    kind = _column_kind(column)
    if kind == "boolean":
        if isinstance(value, bool):
            return value
        lowered = str(value).strip().lower()
        if lowered in {"true", "1", "ya", "yes"}:
            return True
        if lowered in {"false", "0", "tidak", "no"}:
            return False
        raise HTTPException(status_code=422, detail=f"Nilai filter untuk kolom {column_name} harus boolean.")
    if kind == "integer":
        try:
            return int(value)
        except (TypeError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=f"Nilai filter untuk kolom {column_name} harus bilangan bulat.") from exc
    if kind == "number":
        try:
            return float(value)
        except (TypeError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=f"Nilai filter untuk kolom {column_name} harus angka.") from exc
    if kind == "datetime":
        raw = str(value).strip().replace("Z", "+00:00")
        try:
            parsed = datetime.fromisoformat(raw)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=f"Nilai filter untuk kolom {column_name} harus tanggal-waktu ISO.") from exc
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    if kind == "date":
        try:
            return date.fromisoformat(str(value).strip()[:10])
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=f"Nilai filter untuk kolom {column_name} harus tanggal YYYY-MM-DD.") from exc
    return str(value)[:200]


def _normalize_filters(spec: TableSpec, raw_filters: Any) -> list[ColumnElement[bool]]:
    if raw_filters is None:
        return []
    if not isinstance(raw_filters, list):
        raise HTTPException(status_code=422, detail="Filter harus berupa daftar.")
    if len(raw_filters) > MAX_FILTERS:
        raise HTTPException(status_code=422, detail=f"Maksimal {MAX_FILTERS} filter per permintaan.")
    columns = _column_map(spec)
    clauses: list[ColumnElement[bool]] = []
    for item in raw_filters:
        if not isinstance(item, dict):
            raise HTTPException(status_code=422, detail="Setiap filter harus berupa objek.")
        column_name = _resolve_column(spec, item.get("column") or item.get("field") or item.get("kolom"))
        column = columns[column_name]
        kind = _column_kind(column)
        raw_op = str(item.get("op") or item.get("operator") or "eq").strip().lower()
        op = OP_ALIASES.get(raw_op, raw_op)
        if op not in FILTER_OPS:
            raise HTTPException(status_code=422, detail="Operator filter tidak didukung.")
        if op == "is_null":
            clauses.append(column.is_(None))
            continue
        if op == "not_null":
            clauses.append(column.is_not(None))
            continue
        value = item.get("value")
        if op in {"contains", "startswith", "endswith"} and kind != "text":
            raise HTTPException(status_code=422, detail=f"Operator {op} hanya untuk kolom teks.")
        if op in {"gt", "gte", "lt", "lte"} and kind not in COMPARABLE_KINDS:
            raise HTTPException(status_code=422, detail=f"Operator {op} tidak berlaku untuk kolom {column_name}.")
        if op == "in":
            raw_values = value
            if isinstance(raw_values, str):
                raw_values = [part.strip() for part in raw_values.split(",") if part.strip()]
            if not isinstance(raw_values, list) or not raw_values or len(raw_values) > 25:
                raise HTTPException(status_code=422, detail="Operator in membutuhkan 1 sampai 25 nilai.")
            if any(entry is None for entry in raw_values):
                raise HTTPException(status_code=422, detail="Operator in tidak menerima nilai kosong; gunakan is_null.")
            coerced = [_coerce_value(spec, column_name, entry) for entry in raw_values]
            clauses.append(column.in_(coerced))
            continue
        if value is None:
            raise HTTPException(status_code=422, detail="Nilai filter wajib diisi.")
        if op == "eq":
            clauses.append(column == _coerce_value(spec, column_name, value))
        elif op == "neq":
            clauses.append(column != _coerce_value(spec, column_name, value))
        elif op == "contains":
            clauses.append(column.icontains(str(value), autoescape=True))
        elif op == "startswith":
            clauses.append(column.istartswith(str(value), autoescape=True))
        elif op == "endswith":
            clauses.append(column.iendswith(str(value), autoescape=True))
        else:
            coerced = _coerce_value(spec, column_name, value)
            if op == "gt":
                clauses.append(column > coerced)
            elif op == "gte":
                clauses.append(column >= coerced)
            elif op == "lt":
                clauses.append(column < coerced)
            elif op == "lte":
                clauses.append(column <= coerced)
    return clauses


def numeric_column_names(table: str) -> list[str]:
    spec = TABLE_SPECS.get(table)
    if spec is None:
        return []
    columns = _column_map(spec)
    return [name for name in spec.columns if _column_kind(columns[name]) in NUMERIC_KINDS]


def _safe_cell(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, datetime):
        aware = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
        return aware.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, bool):
        return value
    if isinstance(value, float):
        return round(value, 2)
    if isinstance(value, (list, dict)):
        rendered = json.dumps(value, ensure_ascii=False, default=str)
        return rendered if len(rendered) <= MAX_CELL_CHARS else rendered[: MAX_CELL_CHARS - 1] + "…"
    if isinstance(value, str):
        return value if len(value) <= MAX_CELL_CHARS else value[: MAX_CELL_CHARS - 1] + "…"
    return value


def _coerce_bool(value: Any) -> bool:
    if isinstance(value, str):
        return value.strip().lower() not in {"false", "0", "no", "tidak", ""}
    return True if value is None else bool(value)


def _normalize_limit(raw: Any, default: int, maximum: int) -> int:
    try:
        value = int(raw) if raw is not None and raw != "" else default
    except (TypeError, ValueError):
        value = default
    return max(1, min(maximum, value))


def _normalize_columns(spec: TableSpec, raw_columns: Any) -> list[str]:
    if raw_columns is None:
        return list(spec.columns)
    if isinstance(raw_columns, str):
        parts = [part.strip() for part in raw_columns.split(",") if part.strip()]
    elif isinstance(raw_columns, (list, tuple)):
        parts = [str(part).strip() for part in raw_columns if str(part).strip()]
    else:
        raise HTTPException(status_code=422, detail="Kolom harus berupa daftar atau teks dipisah koma.")
    if not parts:
        return list(spec.columns)
    expanded: list[str] = []
    for part in parts:
        if part.lower() in {"*", "semua", "all"}:
            expanded.extend(spec.columns)
        else:
            expanded.append(part)
    if len(expanded) > len(spec.columns) * 2:
        raise HTTPException(status_code=422, detail="Terlalu banyak kolom diminta.")
    selected: list[str] = []
    for part in expanded:
        name = _resolve_column(spec, part)
        if name not in selected:
            selected.append(name)
    return selected


def _count_rows(db: Session, spec: TableSpec, clauses: list[ColumnElement[bool]]) -> int:
    statement = select(func.count()).select_from(spec.model)
    for clause in clauses:
        statement = statement.where(clause)
    try:
        return int(db.execute(statement).scalar_one())
    except SQLAlchemyError as exc:
        raise HTTPException(status_code=422, detail="Permintaan hitung baris tidak dapat diproses.") from exc


def _column_meta(spec: TableSpec, name: str) -> dict[str, Any]:
    column = _column_map(spec)[name]
    kind = _column_kind(column)
    filter_ops = ["eq", "neq", "in", "is_null", "not_null"]
    if kind == "text":
        filter_ops += ["contains", "startswith", "endswith"]
    if kind in COMPARABLE_KINDS:
        filter_ops += ["gt", "gte", "lt", "lte"]
    aggregate_ops = ["count", "min", "max"]
    if kind in NUMERIC_KINDS:
        aggregate_ops += ["sum", "avg"]
    return {
        "name": name,
        "kind": kind,
        "nullable": bool(column.nullable),
        "filter_ops": filter_ops,
        "aggregate_ops": aggregate_ops,
    }


def database_overview(db: Session, user: User) -> dict[str, Any]:
    require_database_admin(user)
    tables: list[dict[str, Any]] = []
    for spec in TABLE_SPECS.values():
        tables.append(
            {
                "table": spec.name,
                "description": spec.description,
                "row_count": _count_rows(db, spec, []),
                "column_count": len(spec.columns),
            }
        )
    return {
        "database": "ELPIJI-X",
        "mode": "read-only",
        "table_count": len(tables),
        "total_rows": sum(int(item["row_count"]) for item in tables),
        "tables": tables,
        "note": "Kredensial, muatan internal chat, SQL mentah, dan file server tidak diekspos.",
    }


def describe_table(db: Session, user: User, table: Any, sample_limit: Any = 3) -> dict[str, Any]:
    spec = _resolve_table(user, table)
    safe_sample_limit = _normalize_limit(sample_limit if sample_limit is not None else 3, 3, 5)
    columns = [_column_meta(spec, name) for name in spec.columns]
    relations: list[dict[str, str]] = []
    for foreign_key in spec.model.__table__.foreign_keys:
        target_table = foreign_key.column.table.name
        if target_table in TABLE_SPECS:
            relations.append(
                {
                    "column": foreign_key.parent.name,
                    "references": f"{target_table}.{foreign_key.column.name}",
                }
            )
    order_name = spec.default_order
    order_column = _column_map(spec)[order_name]
    sample_rows: list[dict[str, Any]] = []
    try:
        statement = select(*(spec.model.__table__.columns[name] for name in spec.columns))
        rows = db.execute(statement.order_by(order_column.desc()).limit(safe_sample_limit)).all()
    except SQLAlchemyError as exc:
        raise HTTPException(status_code=422, detail="Permintaan deskripsi tabel tidak dapat diproses.") from exc
    for row in rows:
        sample_rows.append({name: _safe_cell(row[index]) for index, name in enumerate(spec.columns)})
    return {
        "table": spec.name,
        "description": spec.description,
        "row_count": _count_rows(db, spec, []),
        "columns": columns,
        "relations": relations,
        "sample_rows": sample_rows,
        "mode": "read-only",
    }


def query_table(
    db: Session,
    user: User,
    table: Any,
    columns: Any = None,
    filters: Any = None,
    order_by: Any = None,
    descending: Any = True,
    limit: Any = 10,
) -> dict[str, Any]:
    spec = _resolve_table(user, table)
    selected = _normalize_columns(spec, columns)
    clauses = _normalize_filters(spec, filters)
    safe_limit = _normalize_limit(limit, 10, MAX_QUERY_ROWS)
    order_name = _resolve_column(spec, order_by) if order_by not in (None, "") else spec.default_order
    order_column = _column_map(spec)[order_name]
    descending_flag = _coerce_bool(descending)
    statement = select(*(spec.model.__table__.columns[name] for name in selected))
    for clause in clauses:
        statement = statement.where(clause)
    statement = statement.order_by(order_column.desc() if descending_flag else order_column.asc()).limit(safe_limit)
    try:
        rows = db.execute(statement).all()
    except SQLAlchemyError as exc:
        raise HTTPException(status_code=422, detail="Permintaan data tabel tidak dapat diproses.") from exc
    serialized = [
        {name: _safe_cell(row[index]) for index, name in enumerate(selected)}
        for row in rows
    ]
    return {
        "table": spec.name,
        "description": spec.description,
        "columns": selected,
        "order_by": order_name,
        "descending": descending_flag,
        "limit": safe_limit,
        "total_matched": _count_rows(db, spec, clauses),
        "returned": len(serialized),
        "rows": serialized,
        "mode": "read-only",
    }


def _normalize_metrics(spec: TableSpec, raw_metrics: Any) -> list[dict[str, Any]]:
    if raw_metrics is None or raw_metrics == []:
        raw_metrics = [{"op": "count"}]
    if isinstance(raw_metrics, dict):
        raw_metrics = [raw_metrics]
    if not isinstance(raw_metrics, list):
        raise HTTPException(status_code=422, detail="Metrik agregasi harus berupa daftar.")
    if len(raw_metrics) > MAX_METRICS:
        raise HTTPException(status_code=422, detail=f"Maksimal {MAX_METRICS} metrik per agregasi.")
    columns = _column_map(spec)
    normalized: list[dict[str, Any]] = []
    used_aliases: set[str] = set()
    for index, item in enumerate(raw_metrics):
        if not isinstance(item, dict):
            raise HTTPException(status_code=422, detail="Setiap metrik harus berupa objek.")
        op = str(item.get("op") or item.get("function") or "count").strip().lower()
        if op not in AGGREGATE_OPS:
            raise HTTPException(status_code=422, detail="Operasi agregasi tidak didukung.")
        column_name: str | None = None
        raw_column = item.get("column") or item.get("field") or item.get("kolom")
        if raw_column not in (None, "", "*"):
            column_name = _resolve_column(spec, raw_column)
            kind = _column_kind(columns[column_name])
            if op in {"sum", "avg"} and kind not in NUMERIC_KINDS:
                raise HTTPException(status_code=422, detail=f"Operasi {op} hanya untuk kolom angka.")
        elif op in {"sum", "avg", "min", "max"}:
            raise HTTPException(status_code=422, detail=f"Operasi {op} membutuhkan nama kolom.")
        base_alias = "count" if op == "count" and column_name is None else f"{op}_{column_name or 'rows'}"
        raw_alias = str(item.get("alias") or "").strip().lower()
        alias = re.sub(r"[^a-z0-9_]", "_", raw_alias) if raw_alias else base_alias
        alias = re.sub(r"_+", "_", alias).strip("_")[:32] or base_alias
        if alias in used_aliases:
            alias = f"{alias}_{index + 1}"
        used_aliases.add(alias)
        normalized.append({"op": op, "column": column_name, "alias": alias})
    return normalized


def aggregate_table(
    db: Session,
    user: User,
    table: Any,
    group_by: Any = None,
    metrics: Any = None,
    filters: Any = None,
    limit: Any = 15,
) -> dict[str, Any]:
    spec = _resolve_table(user, table)
    columns = _column_map(spec)
    group_name: str | None = None
    if group_by not in (None, "", "*"):
        group_name = _resolve_column(spec, group_by)
    normalized_metrics = _normalize_metrics(spec, metrics)
    used_aliases = {group_name} if group_name else set()
    for metric in normalized_metrics:
        alias = metric["alias"]
        if alias in used_aliases or len(alias) > 38:
            base = alias[:34] or "metric"
            candidate = f"{base}_agg"
            counter = 2
            while candidate in used_aliases:
                candidate = f"{base}_{counter}_agg"
                counter += 1
            metric["alias"] = candidate
        used_aliases.add(metric["alias"])
    clauses = _normalize_filters(spec, filters)
    safe_limit = _normalize_limit(limit, 15, MAX_AGGREGATE_GROUPS)
    expressions: list[ColumnElement[Any]] = []
    for metric in normalized_metrics:
        column_name = metric["column"]
        column = columns[column_name] if column_name else None
        op = metric["op"]
        if op == "count":
            function = func.count() if column is None else func.count(column)
        elif op == "sum":
            function = func.sum(column)
        elif op == "avg":
            function = func.avg(column)
        elif op == "min":
            function = func.min(column)
        else:
            function = func.max(column)
        expressions.append(function.label(metric["alias"]))
    group_column = columns[group_name] if group_name else None
    selected_columns: list[ColumnElement[Any]] = ([group_column] if group_column is not None else []) + expressions
    statement = select(*selected_columns).select_from(spec.model)
    for clause in clauses:
        statement = statement.where(clause)
    if group_column is not None:
        statement = statement.group_by(group_column).order_by(expressions[0].desc()).limit(safe_limit)
    try:
        rows = db.execute(statement).all()
    except SQLAlchemyError as exc:
        raise HTTPException(status_code=422, detail="Permintaan agregasi tabel tidak dapat diproses.") from exc
    serialized: list[dict[str, Any]] = []
    for row in rows:
        item: dict[str, Any] = {}
        offset = 0
        if group_name is not None:
            item[group_name] = _safe_cell(row[0])
            offset = 1
        for index, metric in enumerate(normalized_metrics):
            value = _safe_cell(row[index + offset])
            if isinstance(value, float):
                value = round(value, 2)
            item[metric["alias"]] = value
        serialized.append(item)
    return {
        "table": spec.name,
        "description": spec.description,
        "group_by": group_name,
        "metrics": normalized_metrics,
        "limit": safe_limit,
        "returned": len(serialized),
        "rows": serialized,
        "mode": "read-only",
    }
