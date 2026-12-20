"""Pydantic v2 request/response contracts shared by the API and the SPA."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any, Literal

from pydantic import BaseModel as _PydanticBaseModel
from pydantic import ConfigDict, Field, field_serializer, field_validator, model_validator


class BaseModel(_PydanticBaseModel):
    """Every response datetime is emitted as explicit UTC (Z suffix)."""

    @field_serializer("*", when_used="json")
    def _serialize_datetime(self, value: Any, _info: Any) -> Any:
        if isinstance(value, datetime):
            aware = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
            return aware.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        return value


from .models import (
    ALL_CATEGORIES,
    CYLINDER_VARIANTS,
    EXPENSE_CATEGORIES,
    INCOME_CATEGORIES,
    NAV_STYLES,
    ORDER_STATUSES,
    PAYMENT_METHODS,
    ROLES,
    SOURCES,
)

Role = Literal["admin", "petugas", "warga"]
TxType = Literal["income", "expense"]
Variant = Literal[
    "LPG 3 kg (Melon)",
    "Bright Gas 5.5 kg",
    "Elpiji 12 kg",
    "Non-Tabung / Operasional",
]
PaymentMethod = Literal[
    "QRIS", "Tunai / Cash", "Transfer Bank", "SeaBank", "GoPay", "DANA"
]
NavStyle = Literal[
    "liquid_glass", "neon_lens", "bounce", "neon_wave", "spotlight", "floating_button"
]
OrderStatus = Literal["Menunggu", "Diproses", "Diantar", "Selesai", "Dibatalkan"]
Source = Literal["manual", "ai_chat", "recurring", "seed"]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Auth & users
# ---------------------------------------------------------------------------


class UserRegister(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=190)
    password: str = Field(min_length=8, max_length=128)
    organization_name: str = Field(default="Rumah Tangga", max_length=190)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        email = value.strip().lower()
        if "@" not in email or "." not in email.split("@")[-1]:
            raise ValueError("Format email tidak valid.")
        return email


class UserLogin(BaseModel):
    email: str
    password: str
    role: Role | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserOut"


class UserOut(ORMModel):
    id: int
    full_name: str
    email: str
    role: Role
    organization_name: str
    nik_masked: str | None = None
    avatar_initials: str
    monthly_income_target: float
    monthly_expense_limit: float
    monthly_subsidy_quota: int
    used_subsidy_quota: int
    preferred_nav_style: NavStyle
    created_at: datetime


class PreferencesUpdate(BaseModel):
    preferred_nav_style: NavStyle


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    organization_name: str | None = Field(default=None, max_length=190)
    monthly_income_target: float | None = Field(default=None, ge=0)
    monthly_expense_limit: float | None = Field(default=None, ge=0)
    monthly_subsidy_quota: int | None = Field(default=None, ge=0, le=50)


class DemoLogin(BaseModel):
    role: Role


# ---------------------------------------------------------------------------
# Transactions
# ---------------------------------------------------------------------------


class TransactionBase(BaseModel):
    title: str = Field(min_length=2, max_length=220)
    amount: float = Field(gt=0, le=10_000_000_000)
    type: TxType
    category: str | None = None
    cylinder_variant: Variant = "Non-Tabung / Operasional"
    cylinder_qty: int = Field(default=0, ge=0, le=10_000)
    payment_method: PaymentMethod = "Tunai / Cash"
    counterparty_name: str = Field(default="", max_length=190)
    notes: str | None = Field(default=None, max_length=2000)
    tags: list[str] = Field(default_factory=list)
    transaction_date: datetime | None = None

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str | None) -> str | None:
        if value is not None and value not in ALL_CATEGORIES:
            raise ValueError("Kategori bukan kategori resmi ELPIJI-X.")
        return value

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, value: list[str]) -> list[str]:
        return [tag.strip()[:32] for tag in value if tag.strip()][:12]


class TransactionCreate(TransactionBase):
    source: Source = "manual"


class TransactionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=220)
    amount: float | None = Field(default=None, gt=0, le=10_000_000_000)
    type: TxType | None = None
    category: str | None = None
    cylinder_variant: Variant | None = None
    cylinder_qty: int | None = Field(default=None, ge=0, le=10_000)
    payment_method: PaymentMethod | None = None
    counterparty_name: str | None = Field(default=None, max_length=190)
    notes: str | None = Field(default=None, max_length=2000)
    tags: list[str] | None = None
    transaction_date: datetime | None = None

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str | None) -> str | None:
        if value is not None and value not in ALL_CATEGORIES:
            raise ValueError("Kategori bukan kategori resmi ELPIJI-X.")
        return value


class TransactionOut(ORMModel):
    id: int
    user_id: int
    user_name: str | None = None
    title: str
    amount: float
    type: TxType
    category: str
    cylinder_variant: Variant
    cylinder_qty: int
    payment_method: PaymentMethod
    counterparty_name: str
    notes: str | None
    tags: list[str]
    is_anomaly: bool
    is_anomaly_reviewed: bool
    anomaly_score: float = Field(ge=0, le=1)
    anomaly_reason: str | None
    ml_confidence: float
    source: Source
    transaction_date: datetime
    created_at: datetime
    order_id: int | None = None


class TransactionPage(BaseModel):
    items: list[TransactionOut]
    total: int
    page: int
    page_size: int
    totals: dict[str, float]


class BulkDeleteRequest(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=500)


class BulkDeleteResponse(BaseModel):
    deleted: int


class TransactionSummary(BaseModel):
    income: float
    expense: float
    net: float
    count: int
    anomaly_count: int
    by_category: list[dict[str, Any]]
    by_variant: list[dict[str, Any]]


# ---------------------------------------------------------------------------
# Stocks & orders
# ---------------------------------------------------------------------------


class StockOut(ORMModel):
    id: int
    variant: Variant
    full_cylinders: int
    empty_cylinders: int
    max_capacity: int
    unit_price: float
    weight_kg: float = 0.0
    short_label: str = ""
    fill_percent: float = 0.0
    theme_color: str
    pangkalan_name: str
    district: str
    address: str
    latitude: float | None = None
    longitude: float | None = None
    is_primary: bool
    updated_at: datetime


class StockCreate(BaseModel):
    variant: Variant
    full_cylinders: int = Field(ge=0, le=100_000)
    empty_cylinders: int = Field(ge=0, le=100_000)
    max_capacity: int = Field(gt=0, le=100_000)
    unit_price: float = Field(gt=0)
    pangkalan_name: str = Field(min_length=2, max_length=190)
    district: str = Field(default="Palembang", max_length=120)
    address: str = Field(default="", max_length=255)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    is_primary: bool = False

    @model_validator(mode="after")
    def validate_coordinate_pair(self) -> "StockCreate":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Koordinat pangkalan harus diisi berpasangan.")
        return self


class StockUpdate(BaseModel):
    full_cylinders: int | None = Field(default=None, ge=0, le=100_000)
    empty_cylinders: int | None = Field(default=None, ge=0, le=100_000)
    max_capacity: int | None = Field(default=None, gt=0, le=100_000)
    unit_price: float | None = Field(default=None, gt=0)
    pangkalan_name: str | None = Field(default=None, min_length=2, max_length=190)
    district: str | None = Field(default=None, max_length=120)
    address: str | None = Field(default=None, max_length=255)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class RestockRequest(BaseModel):
    stock_id: int | None = None
    variant: Variant | None = None
    full_delta: int = Field(default=0, ge=-10_000, le=10_000)
    empty_delta: int = Field(default=0, ge=-10_000, le=10_000)
    reason: str = Field(default="", max_length=255)

    @model_validator(mode="after")
    def exactly_one_target(self) -> "RestockRequest":
        if self.stock_id is None and self.variant is None:
            raise ValueError("Pilih stok atau varian tabung.")
        if self.full_delta == 0 and self.empty_delta == 0:
            raise ValueError("Perubahan stok tidak boleh nol.")
        return self


class StockAdjustRequest(BaseModel):
    delta_full: int = Field(default=0, ge=-10_000, le=10_000)
    delta_empty: int = Field(default=0, ge=-10_000, le=10_000)
    reason: str = Field(default="", max_length=255)

    @model_validator(mode="after")
    def at_least_one_delta(self) -> "StockAdjustRequest":
        if self.delta_full == 0 and self.delta_empty == 0:
            raise ValueError("Perubahan stok tidak boleh nol.")
        return self


class StockAggregate(BaseModel):
    variant: Variant
    full_cylinders: int
    empty_cylinders: int
    max_capacity: int
    unit_price: float
    low_stock: bool
    pangkalan_count: int


class OrderCreate(BaseModel):
    cylinder_variant: Variant
    quantity: int = Field(ge=1, le=50)
    stock_id: int | None = None
    delivery_address: str = Field(min_length=5, max_length=255)
    payment_method: PaymentMethod = "QRIS"
    notes: str | None = Field(default=None, max_length=1000)
    destination_lat: float | None = Field(default=None, ge=-90, le=90)
    destination_lon: float | None = Field(default=None, ge=-180, le=180)

    @model_validator(mode="after")
    def validate_destination_pair(self) -> "OrderCreate":
        if (self.destination_lat is None) != (self.destination_lon is None):
            raise ValueError("Koordinat tujuan harus diisi berpasangan.")
        return self


class OrderStatusUpdate(BaseModel):
    status: OrderStatus


class DestinationUpdate(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class CourierLocationUpdate(DestinationUpdate):
    accuracy_m: float | None = Field(default=None, ge=0, le=100_000)


class OrderTrackingPointOut(BaseModel):
    latitude: float
    longitude: float
    accuracy_m: float | None = None
    recorded_at: datetime


class OrderOut(ORMModel):
    id: int
    order_code: str
    warga_id: int
    warga_name: str | None = None
    nik_verified: bool
    stock_id: int
    cylinder_variant: Variant
    quantity: int
    total_price: float
    payment_method: PaymentMethod
    status: OrderStatus
    delivery_address: str
    destination_lat: float | None = None
    destination_lon: float | None = None
    origin_lat: float | None = None
    origin_lon: float | None = None
    courier_name: str = ""
    courier_lat: float | None = None
    courier_lon: float | None = None
    courier_accuracy_m: float | None = None
    courier_located_at: datetime | None = None
    dispatched_at: datetime | None = None
    notes: str | None
    pangkalan_name: str | None = None
    created_at: datetime
    updated_at: datetime
    completed_at: datetime | None


class OrderPage(BaseModel):
    items: list[OrderOut]
    total: int
    page: int
    page_size: int


class OrderTrackingOut(BaseModel):
    order: OrderOut
    points: list[OrderTrackingPointOut]
    distance_km: float | None = None
    eta_minutes: int | None = None
    distance_source: Literal["courier", "pangkalan"] | None = None
    eta_note: str = ""
    server_time: datetime


# ---------------------------------------------------------------------------
# Goals, budgets, recurring rules
# ---------------------------------------------------------------------------


class GoalCreate(BaseModel):
    name: str = Field(min_length=3, max_length=190)
    target_amount: float = Field(gt=0, le=100_000_000_000)
    current_amount: float = Field(default=0, ge=0)
    deadline: date | None = None


class GoalUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=190)
    target_amount: float | None = Field(default=None, gt=0)
    current_amount: float | None = Field(default=None, ge=0)
    deadline: date | None = None


class GoalMutation(BaseModel):
    amount: float = Field(gt=0, le=100_000_000_000)


class GoalOut(ORMModel):
    id: int
    user_id: int
    user_name: str | None = None
    name: str
    target_amount: float
    current_amount: float
    deadline: date | None
    created_at: datetime


class BudgetCreate(BaseModel):
    category: str
    monthly_limit: float = Field(gt=0, le=100_000_000_000)
    month: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}$")

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str) -> str:
        if value not in EXPENSE_CATEGORIES:
            raise ValueError("Budget hanya untuk kategori pengeluaran resmi.")
        return value


class BudgetUpdate(BaseModel):
    monthly_limit: float | None = Field(default=None, gt=0)
    category: str | None = None

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str | None) -> str | None:
        if value is not None and value not in EXPENSE_CATEGORIES:
            raise ValueError("Budget hanya untuk kategori pengeluaran resmi.")
        return value


class BudgetOut(ORMModel):
    id: int
    user_id: int
    category: str
    monthly_limit: float
    month: str
    spent: float = 0.0
    remaining: float = 0.0
    percent: float = 0.0
    status: Literal["safe", "warning", "exceeded"] = "safe"
    created_at: datetime


class RecurringCreate(BaseModel):
    title: str = Field(min_length=3, max_length=190)
    amount: float = Field(gt=0, le=100_000_000_000)
    type: TxType = "expense"
    category: str
    cylinder_variant: Variant = "Non-Tabung / Operasional"
    cylinder_qty: int = Field(default=0, ge=0, le=10_000)
    payment_method: PaymentMethod = "Tunai / Cash"
    counterparty_name: str = Field(default="", max_length=190)
    frequency: Literal["daily", "weekly", "monthly"]
    next_due: date
    is_active: bool = True

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str) -> str:
        if value not in ALL_CATEGORIES:
            raise ValueError("Kategori bukan kategori resmi ELPIJI-X.")
        return value


class RecurringUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=190)
    amount: float | None = Field(default=None, gt=0)
    type: TxType | None = None
    category: str | None = None
    cylinder_variant: Variant | None = None
    cylinder_qty: int | None = Field(default=None, ge=0)
    payment_method: PaymentMethod | None = None
    frequency: Literal["daily", "weekly", "monthly"] | None = None
    next_due: date | None = None
    is_active: bool | None = None


class RecurringOut(ORMModel):
    id: int
    user_id: int
    title: str
    amount: float
    type: TxType
    category: str
    cylinder_variant: Variant
    cylinder_qty: int
    payment_method: PaymentMethod
    counterparty_name: str
    frequency: str
    next_due: date
    is_active: bool
    last_run_at: datetime | None
    created_at: datetime


class RunDueResponse(BaseModel):
    executed: int
    rules: list[int]
    transactions: list[int]


# ---------------------------------------------------------------------------
# Chat & audit
# ---------------------------------------------------------------------------


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: str = Field(default="lisa-main", min_length=3, max_length=64)


class ChatMessageOut(ORMModel):
    id: int
    session_id: str
    role: str
    content: str
    intent_type: str
    action_payload: dict[str, Any] | None
    emotion_state: str
    created_at: datetime


class AuditOut(ORMModel):
    id: int
    user_id: int | None
    user_name: str | None = None
    action: str
    entity: str
    entity_id: int | None
    detail: dict[str, Any]
    created_at: datetime


# ---------------------------------------------------------------------------
# Machine learning
# ---------------------------------------------------------------------------


class MetricSet(BaseModel):
    r2: float
    mae: float
    rmse: float


class ForecastPoint(BaseModel):
    label: str
    date: str
    predicted: float
    lower: float
    upper: float


class ForecastSeries(BaseModel):
    metric: Literal["expense", "income", "net"]
    predicted_total: float
    average_daily: float
    points: list[ForecastPoint]
    metrics: MetricSet
    weights: dict[str, float]
    model_version: int


class ForecastResponse(BaseModel):
    horizon: int
    generated_at: datetime
    expense: ForecastSeries
    income: ForecastSeries
    net: ForecastSeries
    note: str


class AnomalyItem(BaseModel):
    id: int
    title: str
    amount: float
    type: TxType
    category: str
    cylinder_variant: str
    cylinder_qty: int
    transaction_date: datetime
    anomaly_score: float = Field(ge=0, le=1)
    anomaly_reason: str | None
    severity: Literal["low", "medium", "high", "critical"]
    is_reviewed: bool
    user_name: str | None = None


class AnomalyList(BaseModel):
    items: list[AnomalyItem]
    active_count: int
    total_flagged: int


class DriverItem(BaseModel):
    label: str
    weight: float
    description: str


class PersonaPoint(BaseModel):
    date: str
    x: float
    y: float
    cluster: int
    label: str


class PersonaSummary(BaseModel):
    label: str
    description: str
    points: list[PersonaPoint]
    clusters: list[dict[str, Any]]


class MlInsights(BaseModel):
    model_version: int
    trained_at: datetime
    transaction_count: int
    anomaly_count: int
    data_available: bool = False
    expense_metrics: MetricSet
    income_metrics: MetricSet
    drivers: list[DriverItem]
    persona: PersonaSummary
    forecast_7: ForecastSeries
    forecast_30: ForecastSeries
    next_day_expense: float
    accuracy_percent: float = 0.0
    r2_score: float = 0.0
    mae_rupiah: float = 0.0
    rmse_rupiah: float = 0.0
    anomaly_rate_percent: float = 0.0
    top_drivers: list[DriverItem] = Field(default_factory=list)
    clusters: list[dict[str, Any]] = Field(default_factory=list)
    anomalies: list[dict[str, Any]] = Field(default_factory=list)
    forecast_timeline: list[dict[str, Any]] = Field(default_factory=list)


class ProfitAmounts(BaseModel):
    income: float
    expense: float
    net: float


class ProfitHistoryItem(BaseModel):
    month: str
    label: str
    income: float
    expense: float
    net: float
    outcome: Literal["profit", "rugi"]
    is_partial: bool


class ProfitFactor(BaseModel):
    label: str
    amount: float
    tone: Literal["positive", "negative", "neutral"]
    description: str


class ProfitMetrics(BaseModel):
    r2: float
    mae: float
    rmse: float


class ProfitInterval(BaseModel):
    lower: float
    upper: float


class ProfitPredictionResponse(BaseModel):
    month: str
    month_label: str
    as_of: str
    period_start: str
    period_end: str
    days_elapsed: int
    days_remaining: int
    simulations: int
    model_version: int
    actual: ProfitAmounts
    projected_remaining: ProfitAmounts
    projected_month_end: ProfitAmounts
    prediction: Literal["profit", "rugi"]
    probability_profit: float = Field(ge=0, le=1)
    probability_loss: float = Field(ge=0, le=1)
    confidence_percent: float = Field(ge=0, le=100)
    net_interval_90: ProfitInterval
    history: list[ProfitHistoryItem]
    factors: list[ProfitFactor]
    metrics: dict[str, ProfitMetrics]
    method: str
    summary: str
    note: str
    generated_at: datetime


class CategoryPredictionRequest(BaseModel):
    title: str = Field(min_length=1, max_length=220)
    type: TxType | None = None
    amount: float | None = Field(default=None, ge=0)


class CategoryPredictionResponse(BaseModel):
    category: str
    type: TxType
    confidence: float
    alternatives: list[dict[str, Any]]


class WhatIfRequest(BaseModel):
    savings_percent: float = Field(default=15, ge=0, le=50)
    extra_volume_percent: float = Field(default=10, ge=0, le=50)
    months: int = Field(default=12, ge=3, le=24)
    # Spec-compatible aliases; mapped into the canonical fields above.
    expense_reduction_percent: float | None = Field(default=None, ge=0, le=50)
    extra_cylinders_per_week: float | None = Field(default=None, ge=0, le=450)
    horizon_months: int | None = Field(default=None, ge=3, le=24)

    @model_validator(mode="after")
    def _apply_aliases(self) -> "WhatIfRequest":
        if self.expense_reduction_percent is not None:
            self.savings_percent = self.expense_reduction_percent
        if self.extra_cylinders_per_week is not None:
            self.extra_volume_percent = max(0.0, min(50.0, round(self.extra_cylinders_per_week / 3)))
        if self.horizon_months is not None:
            self.months = self.horizon_months
        return self


class WhatIfGoal(BaseModel):
    id: int
    name: str
    target_amount: float
    current_amount: float
    baseline_months: int | None
    scenario_months: int | None
    baseline_date: str | None
    scenario_date: str | None
    accelerated_days: int | None


class WhatIfResponse(BaseModel):
    months: int
    baseline_monthly_net: float
    scenario_monthly_net: float
    cumulative_extra_profit: float = 0.0
    baseline_trajectory: list[dict[str, Any]]
    scenario_trajectory: list[dict[str, Any]]
    goals: list[WhatIfGoal]
    summary: str


class ReviewAnomalyRequest(BaseModel):
    reviewed: bool = True


class ReviewAnomalyResponse(BaseModel):
    id: int
    is_anomaly: bool
    is_reviewed: bool


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------


class DashboardOverview(BaseModel):
    generated_at: datetime
    role: Role
    user: UserOut
    greeting: str
    hero: dict[str, Any]
    kpis: list[dict[str, Any]]
    weekly: list[dict[str, Any]]
    cashflow: list[dict[str, Any]]
    mix: list[dict[str, Any]]
    vitals: dict[str, Any]
    goals: list[GoalOut]
    budgets: list[BudgetOut]
    recent_transactions: list[TransactionOut]
    recent_orders: list[OrderOut]
    alerts: list[AnomalyItem]
    stock_summary: list[StockAggregate]
    quota: dict[str, Any]
    period: dict[str, str]


TokenResponse.model_rebuild()

__all__ = [
    "Role",
    "TxType",
    "Variant",
    "PaymentMethod",
    "NavStyle",
    "OrderStatus",
    "Source",
    "UserRegister",
    "UserLogin",
    "TokenResponse",
    "UserOut",
    "PreferencesUpdate",
    "ProfileUpdate",
    "DemoLogin",
    "TransactionCreate",
    "TransactionUpdate",
    "TransactionOut",
    "TransactionPage",
    "BulkDeleteRequest",
    "BulkDeleteResponse",
    "TransactionSummary",
    "StockOut",
    "StockCreate",
    "StockUpdate",
    "RestockRequest",
    "StockAggregate",
    "OrderCreate",
    "OrderStatusUpdate",
    "OrderOut",
    "OrderPage",
    "GoalCreate",
    "GoalUpdate",
    "GoalMutation",
    "GoalOut",
    "BudgetCreate",
    "BudgetUpdate",
    "BudgetOut",
    "RecurringCreate",
    "RecurringUpdate",
    "RecurringOut",
    "RunDueResponse",
    "ChatRequest",
    "ChatMessageOut",
    "AuditOut",
    "MetricSet",
    "ForecastPoint",
    "ForecastSeries",
    "ForecastResponse",
    "AnomalyItem",
    "AnomalyList",
    "DriverItem",
    "PersonaPoint",
    "PersonaSummary",
    "MlInsights",
    "ProfitAmounts",
    "ProfitHistoryItem",
    "ProfitFactor",
    "ProfitMetrics",
    "ProfitInterval",
    "ProfitPredictionResponse",
    "CategoryPredictionRequest",
    "CategoryPredictionResponse",
    "WhatIfRequest",
    "WhatIfGoal",
    "WhatIfResponse",
    "ReviewAnomalyRequest",
    "ReviewAnomalyResponse",
    "DashboardOverview",
    "CYLINDER_VARIANTS",
    "INCOME_CATEGORIES",
    "EXPENSE_CATEGORIES",
    "ALL_CATEGORIES",
    "PAYMENT_METHODS",
    "ROLES",
    "SOURCES",
    "ORDER_STATUSES",
    "NAV_STYLES",
]
