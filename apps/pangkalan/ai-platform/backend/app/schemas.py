from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field

from .constants import NAV_STYLES


def _coerce_date(value: Any) -> Any:
    """Accept plain dates or ISO datetimes and normalise to a calendar date."""
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, str):
        cleaned = value.strip()
        if not cleaned:
            return None
        if "T" in cleaned or " " in cleaned:
            try:
                return datetime.fromisoformat(cleaned.replace("Z", "+00:00")).date()
            except ValueError:
                return cleaned[:10]
        return cleaned
    return value


DateLike = Annotated[date, BeforeValidator(_coerce_date)]

TxType = Literal["income", "expense"]
NavStyle = Literal[
    "liquid_glass",
    "neon_lens",
    "bounce",
    "neon_wave",
    "spotlight",
    "floating_button",
]
SourceType = Literal["manual", "ai_chat", "recurring", "seed"]
Frequency = Literal["daily", "weekly", "monthly"]


# ---------------------------------------------------------------------------
# Auth & profile
# ---------------------------------------------------------------------------
class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    currency: str
    monthly_income_target: float
    monthly_expense_limit: float
    preferred_nav_style: str
    is_demo: bool
    created_at: datetime


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(
        min_length=5,
        max_length=255,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    )
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(
        min_length=5,
        max_length=255,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    )
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class PreferencesUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    currency: str | None = Field(default=None, min_length=2, max_length=8)
    monthly_income_target: float | None = Field(default=None, ge=0)
    monthly_expense_limit: float | None = Field(default=None, ge=0)
    preferred_nav_style: NavStyle | None = None


# ---------------------------------------------------------------------------
# Transactions
# ---------------------------------------------------------------------------
class TransactionBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    amount: float = Field(gt=0)
    type: TxType
    category: str = Field(default="Auto (ML)", max_length=80)
    payment_method: str = Field(default="Cash", max_length=40)
    notes: str | None = Field(default=None, max_length=4000)
    tags: str | None = Field(default=None, max_length=255)
    transaction_date: datetime | None = None


class TransactionCreate(TransactionBase):
    source: SourceType = "manual"


class TransactionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    amount: float | None = Field(default=None, gt=0)
    type: TxType | None = None
    category: str | None = Field(default=None, max_length=80)
    payment_method: str | None = Field(default=None, max_length=40)
    notes: str | None = Field(default=None, max_length=4000)
    tags: str | None = Field(default=None, max_length=255)
    transaction_date: datetime | None = None


class TransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    amount: float
    type: str
    category: str
    payment_method: str
    notes: str | None
    tags: str | None
    transaction_date: datetime
    source: str
    is_anomaly: bool
    anomaly_score: float
    anomaly_reason: str | None
    ml_confidence: float
    is_reviewed: bool
    created_at: datetime
    updated_at: datetime


class TransactionListResponse(BaseModel):
    items: list[TransactionOut]
    total_count: int
    filtered_income: float
    filtered_expense: float
    filtered_net: float
    page: int
    page_size: int
    pages: int


class BulkDeleteRequest(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=500)


class BulkDeleteResponse(BaseModel):
    deleted: int
    ids: list[int]


# ---------------------------------------------------------------------------
# Savings goals
# ---------------------------------------------------------------------------
class SavingsGoalCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    target_amount: float = Field(gt=0)
    current_amount: float = Field(default=0, ge=0)
    deadline: DateLike | None = None
    accent_color: str = Field(default="#00F5D4", max_length=20)
    icon: str = Field(default="target", max_length=40)


class SavingsGoalUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    target_amount: float | None = Field(default=None, gt=0)
    deadline: DateLike | None = None
    accent_color: str | None = Field(default=None, max_length=20)
    icon: str | None = Field(default=None, max_length=40)


class SavingsMutation(BaseModel):
    action: Literal["deposit", "withdraw"] = "deposit"
    amount: float = Field(gt=0)
    note: str | None = Field(default=None, max_length=255)


class SavingsGoalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    target_amount: float
    current_amount: float
    deadline: date | None
    accent_color: str
    icon: str
    is_completed: bool
    progress_percentage: float = 0
    estimated_days_to_completion: int | None = None


# ---------------------------------------------------------------------------
# Budgets
# ---------------------------------------------------------------------------
class BudgetCreate(BaseModel):
    category: str = Field(min_length=1, max_length=80)
    monthly_limit: float = Field(gt=0)
    alert_threshold_pct: float = Field(default=80, ge=1, le=100)


class BudgetUpdate(BaseModel):
    monthly_limit: float | None = Field(default=None, gt=0)
    alert_threshold_pct: float | None = Field(default=None, ge=1, le=100)


class BudgetOut(BaseModel):
    id: int
    category: str
    monthly_limit: float
    alert_threshold_pct: float
    spent_amount: float = 0
    remaining_amount: float = 0
    usage_percentage: float = 0
    status_level: Literal["safe", "warning", "exceeded"] = "safe"


# ---------------------------------------------------------------------------
# Recurring
# ---------------------------------------------------------------------------
class RecurringCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    amount: float = Field(gt=0)
    type: TxType = "expense"
    category: str = Field(default="Tagihan & Utilitas", max_length=80)
    payment_method: str = Field(default="Bank Transfer", max_length=40)
    frequency: Frequency = "monthly"
    next_run_date: datetime
    is_active: bool = True
    notes: str | None = Field(default=None, max_length=4000)


class RecurringUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    amount: float | None = Field(default=None, gt=0)
    type: TxType | None = None
    category: str | None = Field(default=None, max_length=80)
    payment_method: str | None = Field(default=None, max_length=40)
    frequency: Frequency | None = None
    next_run_date: datetime | None = None
    is_active: bool | None = None
    notes: str | None = Field(default=None, max_length=4000)


class RecurringOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    amount: float
    type: str
    category: str
    payment_method: str
    frequency: str
    next_run_date: datetime
    is_active: bool
    notes: str | None
    created_at: datetime


class RecurringProcessResponse(BaseModel):
    processed: int
    created_transaction_ids: list[int]
    message: str


# ---------------------------------------------------------------------------
# Chat
# ---------------------------------------------------------------------------
class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    session_id: str = Field(default="main", min_length=1, max_length=80)


class ChatAction(BaseModel):
    tool: str
    status: str
    summary: str
    payload: dict | None = None


class ChatResponse(BaseModel):
    message_id: int
    reply: str
    intent_type: str
    emotion_state: str
    executed_actions: list[dict] = Field(default_factory=list)
    suggested_followups: list[str] = Field(default_factory=list)
    created_at: datetime


class ChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    session_id: str
    role: str
    content: str
    intent_type: str
    action_payload: str | None
    emotion_state: str
    created_at: datetime


class ChatHistoryResponse(BaseModel):
    session_id: str
    messages: list[ChatMessageOut]
    total: int


class SuggestionsResponse(BaseModel):
    suggestions: list[str]


# ---------------------------------------------------------------------------
# ML
# ---------------------------------------------------------------------------
class PredictCategoryRequest(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    type: TxType = "expense"


class CategoryCandidate(BaseModel):
    category: str
    confidence: float


class PredictCategoryResponse(BaseModel):
    category: str
    confidence: float
    top_3_candidates: list[CategoryCandidate]


class SimulateRequest(BaseModel):
    expense_reduction_pct: float = Field(default=0, ge=0, le=50)
    additional_monthly_income: float = Field(default=0, ge=0, le=100_000_000)
    target_category_cuts: dict[str, float] = Field(default_factory=dict)
    simulation_months: int = Field(default=6, ge=1, le=24)


class RetrainResponse(BaseModel):
    status: str
    trained_at: datetime
    transactions_used: int
    metrics: dict
    anomalies_rescanned: int
    duration_ms: int


# ---------------------------------------------------------------------------
# Payments (Midtrans / Xendit)
# ---------------------------------------------------------------------------
GatewayType = Literal["midtrans", "xendit"]
PaymentStatus = Literal["pending", "paid", "expired", "failed"]


class PaymentCreate(BaseModel):
    gateway: GatewayType
    amount: float = Field(ge=10_000, le=100_000_000)
    goal_id: int | None = None
    description: str = Field(default="Top up saldo E-LPG Rayhan", min_length=3, max_length=240)


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    gateway: str
    reference: str
    external_id: str | None
    amount: float
    fee: float
    status: str
    description: str
    goal_id: int | None
    checkout_url: str | None
    is_simulated: bool
    paid_at: datetime | None
    created_at: datetime
    updated_at: datetime


class PaymentCheckoutResponse(BaseModel):
    payment: PaymentOut
    checkout_url: str | None
    simulated: bool
    instructions: str


class PaymentMethodInfo(BaseModel):
    gateway: GatewayType
    label: str
    configured: bool
    mode: Literal["sandbox", "production", "simulation"]
    fee_flat: float
    fee_percent: float
    description: str


class PaymentMethodList(BaseModel):
    items: list[PaymentMethodInfo]
    demo_mode: bool


class PaymentSummary(BaseModel):
    total_paid: float
    total_pending: float
    count: int
    monthly: list[dict]


# ---------------------------------------------------------------------------
# Notes (Tiptap rich text)
# ---------------------------------------------------------------------------
class NoteBase(BaseModel):
    title: str = Field(default="Catatan baru", min_length=1, max_length=200)
    content_html: str = Field(default="", max_length=200_000)
    content_json: dict[str, Any] | None = None
    tags: str | None = Field(default=None, max_length=255)
    is_pinned: bool = False


class NoteCreate(NoteBase):
    pass


class NoteUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    content_html: str | None = Field(default=None, max_length=200_000)
    content_json: dict[str, Any] | None = None
    tags: str | None = Field(default=None, max_length=255)
    is_pinned: bool | None = None


class NoteOut(NoteBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Pangkalan network map
# ---------------------------------------------------------------------------
class DepotOut(BaseModel):
    name: str
    address: str
    phone: str
    latitude: float
    longitude: float
    operational_hours: str
    capacity_3kg: int
    capacity_12kg: int


class ResellerOut(BaseModel):
    id: str
    name: str
    area: str
    address: str
    latitude: float
    longitude: float
    stock_3kg: int
    stock_12kg: int
    monthly_orders: int
    status: Literal["active", "low_stock", "maintenance"]
    distance_km: float


class RouteOut(BaseModel):
    id: str
    day: str
    reseller_ids: list[str]
    vehicle: str
    departure: str
    estimated_return: str


class PangkalanOverview(BaseModel):
    depot: DepotOut
    resellers: list[ResellerOut]
    routes: list[RouteOut]
    stock: dict[str, int]
    totals: dict[str, int | float]
    generated_at: datetime
