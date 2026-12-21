import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  CircleAlert,
  ClipboardList,
  Home,
  ListPlus,
  MapPin,
  Minus,
  PackageCheck,
  Plus,
  ReceiptText,
  ShieldCheck,
  Target,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../../lib/api";
import { cn, formatDateTime, formatNumber } from "../../../lib/format";
import { ROLE_META } from "../../../lib/roles";
import type { AuditEntry, CylinderOrder, DashboardOverview, Role, SavingsGoal, StockAggregate, Transaction } from "../../../types";
import { formatRupiah } from "../../v12Data";
import { V12EmptyCompact } from "../EmptyCompact";

interface RoleOverviewPanelProps {
  role: Role;
  dashboard?: DashboardOverview;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}


function HeroMetric({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5 backdrop-blur-sm">
      <div className="flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-[0.14em] text-white/55">
        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </div>
      <p className="v12-tabular mt-1 truncate text-[16px] font-black leading-tight tracking-tight text-white sm:text-[18px]">
        {value}
      </p>
      {note ? <p className="mt-0.5 truncate text-[10px] font-medium text-white/55">{note}</p> : null}
    </div>
  );
}

interface HeroAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  solid?: boolean;
}

function RoleHero({
  role,
  eyebrow,
  title,
  description,
  metrics,
  actions,
  children,
  ariaLabel,
}: {
  role: Role;
  eyebrow: string;
  title: string;
  description: string;
  metrics: ReactNode;
  actions: HeroAction[];
  children?: ReactNode;
  ariaLabel: string;
}) {
  const meta = ROLE_META[role];
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-[26px] border border-white/15 bg-gradient-to-br p-5 text-white shadow-[0_22px_54px_-24px_rgba(6,78,59,0.55)] sm:p-6",
        meta.heroGradient,
      )}
      aria-label={ariaLabel}
    >
      <span
        className={cn("pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r", meta.barGradient)}
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-white/10 blur-3xl"
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute -bottom-28 -left-16 h-64 w-64 rounded-full bg-sky-400/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/55">{eyebrow}</p>
            <h2 className="mt-1 text-[24px] font-black leading-tight tracking-[-0.03em] sm:text-[28px]">
              {title}
            </h2>
            <p className="mt-1.5 max-w-[62ch] text-xs font-medium leading-relaxed text-white/70">
              {description}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  type="button"
                  className={cn("v12-hero-cta", action.solid && "is-solid")}
                  onClick={action.onClick}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {action.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">{metrics}</div>
        {children}
      </div>
    </section>
  );
}

function RoleCard({
  title,
  icon: Icon,
  aside,
  children,
  className,
}: {
  title: string;
  icon: LucideIcon;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "v12-glass-card v12-carte v12-card-3d flex min-w-0 flex-col gap-3 p-4 sm:p-5",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="v12-empty-icon shrink-0" aria-hidden="true">
            <Icon className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <h3 className="truncate text-[13px] font-extrabold tracking-tight text-[var(--v12-text-primary)]">
            {title}
          </h3>
        </div>
        {aside}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">{children}</div>
    </article>
  );
}

function ThinRow({ label, value, tone = "neutral" }: { label: string; value: string; tone?: "neutral" | "up" | "down" }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-chip)] px-3 py-2">
      <span className="min-w-0 truncate text-[11px] font-semibold text-[var(--v12-text-secondary)]">{label}</span>
      <span
        className={cn(
          "v12-tabular shrink-0 text-[11.5px] font-extrabold",
          tone === "up"
            ? "text-[var(--v12-accent-positive)]"
            : tone === "down"
              ? "text-[var(--v12-accent-negative)]"
              : "text-[var(--v12-text-primary)]",
        )}
      >
        {value}
      </span>
    </div>
  );
}

function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--v12-surface-track)]"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(safe)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span
        className="block h-full rounded-full bg-gradient-to-r from-[var(--v12-cta-start)] to-[var(--v12-cta-end)]"
        style={{ width: `${safe}%` }}
      />
    </div>
  );
}

function VariantDot({ variant }: { variant: string }) {
  const color =
    variant === "LPG 3 kg (Melon)"
      ? "#16A34A"
      : variant === "Bright Gas 5.5 kg"
        ? "#DB2777"
        : variant === "Elpiji 12 kg"
          ? "#0284C7"
          : "#94A3B8";
  return <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />;
}

function stockBadge(stock: StockAggregate): { label: string; className: string } {
  if (stock.full_cylinders <= 0) return { label: "Kosong", className: "is-empty" };
  if (stock.low_stock) return { label: "Menipis", className: "is-tertiary" };
  return { label: "Aman", className: "is-primary" };
}

function TransactionRow({ tx }: { tx: Transaction }) {
  const income = tx.type === "income";
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-chip)] px-2.5 py-2">
      <span
        className={cn(
          "grid h-7 w-7 shrink-0 place-items-center rounded-lg",
          income
            ? "bg-[var(--v12-accent-primary-soft)] text-[var(--v12-accent-positive)]"
            : "bg-[var(--v12-surface-track)] text-[var(--v12-accent-negative)]",
        )}
        aria-hidden="true"
      >
        {income ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11.5px] font-bold text-[var(--v12-text-primary)]">{tx.title}</p>
        <p className="truncate text-[10px] font-medium text-[var(--v12-text-muted)]">
          {tx.category || "Transaksi"} · {formatDateTime(tx.created_at || tx.transaction_date)}
        </p>
      </div>
      <span
        className={cn(
          "v12-tabular shrink-0 text-[11px] font-extrabold",
          income ? "text-[var(--v12-accent-positive)]" : "text-[var(--v12-accent-negative)]",
        )}
      >
        {income ? "+" : "−"}
        {formatRupiah(tx.amount)}
      </span>
    </div>
  );
}

function OrderRow({ order }: { order: CylinderOrder }) {
  const statusTone =
    order.status === "Selesai"
      ? "is-primary"
      : order.status === "Dibatalkan"
        ? ""
        : "is-secondary";
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-chip)] px-2.5 py-2">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[var(--v12-accent-primary-soft)] text-[var(--v12-role-ink,var(--v12-accent-primary))]" aria-hidden="true">
        <PackageCheck className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11.5px] font-bold text-[var(--v12-text-primary)]">
          {order.warga_name || order.order_code || "Pesanan warga"}
        </p>
        <p className="truncate text-[10px] font-medium text-[var(--v12-text-muted)]">
          {order.quantity} × {order.cylinder_variant} · {order.order_code}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className={cn("v12-chip", statusTone)}>{order.status}</span>
        <span className="v12-tabular text-[10px] font-bold text-[var(--v12-text-secondary)]">
          {formatRupiah(order.total_price)}
        </span>
      </div>
    </div>
  );
}

function GoalRow({ goal }: { goal: SavingsGoal }) {
  const percent = goal.target_amount > 0 ? (goal.current_amount / goal.target_amount) * 100 : 0;
  return (
    <div className="rounded-xl border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-chip)] px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[11.5px] font-bold text-[var(--v12-text-primary)]">{goal.name}</span>
        <span className="v12-tabular shrink-0 text-[10px] font-extrabold text-[var(--v12-role-ink,var(--v12-accent-primary))]">
          {Math.round(Math.max(0, Math.min(100, percent)))}%
        </span>
      </div>
      <div className="mt-1.5">
        <ProgressBar percent={percent} label={`Capaian target ${goal.name} ${Math.round(percent)}%`} />
      </div>
      <p className="v12-tabular mt-1 text-[10px] font-medium text-[var(--v12-text-muted)]">
        {formatRupiah(goal.current_amount)} dari {formatRupiah(goal.target_amount)}
      </p>
    </div>
  );
}


function AdminAuditPreviewCard({ navigate }: { navigate: ReturnType<typeof useNavigate> }) {
  const query = useQuery<AuditEntry[]>({
    queryKey: ["audit", "v12-preview"],
    queryFn: async () => (await api.get<AuditEntry[]>("/api/audit", { params: { limit: 5 } })).data,
    staleTime: 30_000,
    retry: 0,
  });
  const openAudit = (): void => {
    navigate("/app/audit");
  };
  const rows = Array.isArray(query.data) ? query.data : [];

  return (
    <RoleCard
      title="Jejak Audit Terbaru"
      icon={ShieldCheck}
      className="lg:col-span-12"
      aside={
        <button type="button" className="v12-cta-inline" onClick={openAudit}>
          Buka Audit
        </button>
      }
    >
      {query.isLoading ? (
        <p className="py-3 text-center text-[11px] font-medium text-[var(--v12-text-muted)]">
          Memuat jejak audit…
        </p>
      ) : query.isError ? (
        <V12EmptyCompact
          icon={CircleAlert}
          title="Jejak audit belum termuat"
          description="Server belum mengirim data audit. Periksa koneksi lalu buka halaman Audit untuk mencoba lagi."
          action={{ label: "Buka Audit", onClick: openAudit }}
        />
      ) : rows.length === 0 ? (
        <V12EmptyCompact
          icon={ShieldCheck}
          title="Belum ada jejak audit"
          description="Setiap perubahan transaksi, stok, dan pesanan admin akan tercatat otomatis di sini."
          action={{ label: "Buka Audit", onClick: openAudit }}
        />
      ) : (
        <div className="space-y-1.5">
          {rows.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center gap-2.5 rounded-xl border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-chip)] px-3 py-2"
            >
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[11.5px] font-bold text-[var(--v12-text-primary)]">
                  {entry.action}
                </b>
                <span className="block truncate text-[10px] font-medium text-[var(--v12-text-muted)]">
                  {entry.user_name || "Sistem"} · {entry.entity}
                  {entry.entity_id ? ` #${entry.entity_id}` : ""}
                </span>
              </span>
              <span className="v12-tabular shrink-0 font-mono text-[9.5px] font-semibold text-[var(--v12-text-muted)]">
                {formatDateTime(entry.created_at)}
              </span>
            </div>
          ))}
        </div>
      )}
    </RoleCard>
  );
}

function AdminOverview({ dashboard }: { dashboard?: DashboardOverview }) {
  const navigate = useNavigate();
  const hero = dashboard?.hero;
  const income = Math.max(0, Number(hero?.current_income) || 0);
  const expense = Math.max(0, Number(hero?.current_expense) || 0);
  const cash = Number(hero?.cash_balance) || 0;
  const net = income - expense;
  const stockSummary = dashboard?.stock_summary ?? [];
  const activeAlerts = (dashboard?.alerts ?? []).filter((item) => !item.is_reviewed);
  const hasCashData = income > 0 || expense > 0 || cash !== 0;

  const goNewIncome = (): void => {
    navigate("/app/transactions?action=new&type=income");
  };
  const goStock = (): void => {
    navigate("/app/transactions?tab=stok");
  };
  const goAnomalies = (): void => {
    navigate("/app/transactions?anomalies=true");
  };

  return (
    <>
      <RoleHero
        role="admin"
        ariaLabel="Ringkasan Command Center Agen"
        eyebrow={ROLE_META.admin.eyebrow}
        title={dashboard?.greeting ? dashboard.greeting.replace(/,.*/, ".") : "Command Center Agen"}
        description={`${dashboard?.user?.full_name ? `${dashboard.user.full_name}. ` : ""}Pantau konsolidasi kas, stok multi-pangkalan, anomali, dan jejak audit seluruh agen.`}
        metrics={
          <>
            <HeroMetric icon={Wallet} label="Kas Agregat" value={formatRupiah(cash)} note="Saldo kas terverifikasi" />
            <HeroMetric icon={TrendingUp} label="Pemasukan Bulan Ini" value={formatRupiah(income)} note="Seluruh pangkalan" />
            <HeroMetric icon={ArrowDownRight} label="Pengeluaran Bulan Ini" value={formatRupiah(expense)} note="Operasional & restock" />
            <HeroMetric icon={CircleAlert} label="Anomali Aktif" value={formatNumber(activeAlerts.length)} note="Perlu peninjauan admin" />
          </>
        }
        actions={[
          { label: "Buka Audit", icon: ShieldCheck, onClick: () => navigate("/app/audit"), solid: true },
          { label: "Kelola Target", icon: Target, onClick: () => navigate("/app/planning") },
          { label: "Semua Transaksi", icon: ReceiptText, onClick: () => navigate("/app/transactions") },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <RoleCard title="Konsolidasi Kas" icon={Wallet} className="lg:col-span-4" aside={<span className="v12-chip is-primary">Agregat</span>}>
          {!hasCashData ? (
            <V12EmptyCompact
              icon={Wallet}
              title="Belum ada arus kas agen"
              description="Ringkasan pemasukan dan pengeluaran semua pangkalan akan tampil setelah transaksi pertama tercatat."
              action={{ label: "Catat pemasukan", onClick: goNewIncome }}
            />
          ) : (
            <>
              <ThinRow label="Pemasukan bulan ini" value={formatRupiah(income)} tone="up" />
              <ThinRow label="Pengeluaran bulan ini" value={formatRupiah(expense)} tone="down" />
              <ThinRow label="Arus kas bersih" value={formatRupiah(net)} tone={net < 0 ? "down" : "up"} />
              <ThinRow label="Saldo kas tersedia" value={formatRupiah(cash)} />
            </>
          )}
        </RoleCard>

        <RoleCard
          title="Stok Multi-Pangkalan"
          icon={PackageCheck}
          className="lg:col-span-4"
          aside={<span className="v12-chip">{stockSummary.length} varian</span>}
        >
          {stockSummary.length === 0 ? (
            <V12EmptyCompact
              icon={PackageCheck}
              title="Belum ada stok tercatat"
              description="Stok tabung isi dan kosong dari seluruh pangkalan akan diringkas di sini."
              action={{ label: "Kelola stok", onClick: goStock }}
            />
          ) : (
            <>
              {stockSummary.slice(0, 4).map((stock) => {
                const badge = stockBadge(stock);
                return (
                  <div
                    key={stock.variant}
                    className="rounded-xl border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-chip)] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-[11.5px] font-bold text-[var(--v12-text-primary)]">
                        <VariantDot variant={stock.variant} />
                        <span className="truncate">{stock.variant}</span>
                      </span>
                      <span className={cn("v12-chip shrink-0", badge.className)}>{badge.label}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-medium text-[var(--v12-text-muted)]">
                      <span className="v12-tabular">
                        <b className="text-[var(--v12-text-primary)]">{formatNumber(stock.full_cylinders)}</b> isi ·{" "}
                        {formatNumber(stock.empty_cylinders)} kosong
                      </span>
                      <span className="v12-tabular shrink-0">{formatNumber(stock.pangkalan_count)} pangkalan</span>
                    </div>
                    <div className="mt-1.5">
                      <ProgressBar
                        percent={stock.max_capacity > 0 ? (stock.full_cylinders / stock.max_capacity) * 100 : 0}
                        label={`Keterisian stok ${stock.variant}`}
                      />
                    </div>
                  </div>
                );
              })}
              <button type="button" className="v12-cta-inline self-start" onClick={goStock}>
                Kelola stok &amp; pesanan
              </button>
            </>
          )}
        </RoleCard>

        <RoleCard
          title="Anomali Aktif"
          icon={CircleAlert}
          className="lg:col-span-4"
          aside={<span className={cn("v12-chip", activeAlerts.length > 0 ? "is-tertiary" : "is-primary")}>{activeAlerts.length} aktif</span>}
        >
          {activeAlerts.length === 0 ? (
            <V12EmptyCompact
              icon={ShieldCheck}
              title="Tidak ada anomali aktif"
              description="Belum ada transaksi yang ditandai perlu peninjauan. Pengawasan tetap berjalan otomatis."
              action={{ label: "Lihat pengawasan", onClick: goAnomalies }}
            />
          ) : (
            <>
              {activeAlerts.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={goAnomalies}
                  className="rounded-xl border border-[var(--v12-accent-warning-soft)] bg-[var(--v12-accent-warning-soft)] px-3 py-2 text-left transition hover:-translate-y-0.5"
                >
                  <p className="truncate text-[11.5px] font-extrabold text-[var(--v12-text-primary)]">{item.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[10px] font-medium leading-relaxed text-[var(--v12-text-secondary)]">
                    {item.anomaly_reason || `Skor anomali ${Math.round(item.anomaly_score * 100)}%`} ·{" "}
                    {formatRupiah(item.amount)}
                  </p>
                </button>
              ))}
              <button type="button" className="v12-cta-inline self-start" onClick={goAnomalies}>
                Tinjau semua anomali
              </button>
            </>
          )}
        </RoleCard>

        <AdminAuditPreviewCard navigate={navigate} />
      </div>
    </>
  );
}


function PetugasOverview({ dashboard }: { dashboard?: DashboardOverview }) {
  const navigate = useNavigate();
  const hero = dashboard?.hero;
  const income = Math.max(0, Number(hero?.current_income) || 0);
  const expense = Math.max(0, Number(hero?.current_expense) || 0);
  const cash = Number(hero?.cash_balance) || 0;
  const stockSummary = dashboard?.stock_summary ?? [];
  const orders = dashboard?.recent_orders ?? [];
  const transactions = dashboard?.recent_transactions ?? [];
  const activeOrdersFromList = orders.filter((order) => order.status !== "Selesai" && order.status !== "Dibatalkan").length;
  const activeOrders = Math.max(Number(dashboard?.vitals?.active_orders) || 0, activeOrdersFromList);

  const goIncome = (): void => {
    navigate("/app/transactions?action=new&type=income");
  };
  const goExpense = (): void => {
    navigate("/app/transactions?action=new&type=expense");
  };
  const goNew = (): void => {
    navigate("/app/transactions?action=new");
  };
  const goStock = (): void => {
    navigate("/app/transactions?tab=stok");
  };
  const goTracking = (): void => {
    navigate("/app/tracking");
  };

  return (
    <>
      <RoleHero
        role="petugas"
        ariaLabel="Ringkasan Operasional Pangkalan"
        eyebrow={ROLE_META.petugas.eyebrow}
        title={dashboard?.greeting ? dashboard.greeting.replace(/,.*/, ".") : "Operasional Pangkalan"}
        description={`${dashboard?.user?.full_name ? `${dashboard.user.full_name}. ` : ""}Layani warga, catat kasir harian, dan jaga stok tabung pangkalan tetap siap.`}
        metrics={
          <>
            <HeroMetric icon={Wallet} label="Kas Pangkalan" value={formatRupiah(cash)} note="Saldo tersedia" />
            <HeroMetric icon={ArrowUpRight} label="Pemasukan Hari Ini" value={formatRupiah(income)} note="Penjualan & deposit" />
            <HeroMetric icon={ArrowDownRight} label="Pengeluaran Hari Ini" value={formatRupiah(expense)} note="Restock & operasional" />
            <HeroMetric icon={ClipboardList} label="Pesanan Aktif" value={formatNumber(activeOrders)} note="Perlu diproses / diantar" />
          </>
        }
        actions={[
          { label: "Catat Pemasukan", icon: Plus, onClick: goIncome, solid: true },
          { label: "Catat Pengeluaran", icon: Minus, onClick: goExpense },
          { label: "Stok Tabung", icon: PackageCheck, onClick: goStock },
          { label: "Lacak Pengantaran", icon: MapPin, onClick: goTracking },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <RoleCard
          title="Stok Tabung"
          icon={PackageCheck}
          className="lg:col-span-4"
          aside={<span className="v12-chip">{stockSummary.length} varian</span>}
        >
          {stockSummary.length === 0 ? (
            <V12EmptyCompact
              icon={PackageCheck}
              title="Belum ada stok tercatat"
              description="Catat stok tabung isi dan kosong agar penjualan serta restock bisa dipantau."
              action={{ label: "Kelola stok", onClick: goStock }}
            />
          ) : (
            <>
              {stockSummary.slice(0, 4).map((stock) => {
                const badge = stockBadge(stock);
                return (
                  <div
                    key={stock.variant}
                    className="rounded-xl border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-chip)] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-[11.5px] font-bold text-[var(--v12-text-primary)]">
                        <VariantDot variant={stock.variant} />
                        <span className="truncate">{stock.variant}</span>
                      </span>
                      <span className={cn("v12-chip shrink-0", badge.className)}>{badge.label}</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-medium text-[var(--v12-text-muted)]">
                      <span className="v12-tabular">
                        <b className="text-[var(--v12-text-primary)]">{formatNumber(stock.full_cylinders)}</b> isi ·{" "}
                        {formatNumber(stock.empty_cylinders)} kosong
                      </span>
                      <span className="v12-tabular shrink-0">HET {formatRupiah(stock.unit_price)}</span>
                    </div>
                    <div className="mt-1.5">
                      <ProgressBar
                        percent={stock.max_capacity > 0 ? (stock.full_cylinders / stock.max_capacity) * 100 : 0}
                        label={`Keterisian stok ${stock.variant}`}
                      />
                    </div>
                  </div>
                );
              })}
              <button type="button" className="v12-cta-inline self-start" onClick={goStock}>
                Buka stok &amp; pesanan
              </button>
            </>
          )}
        </RoleCard>

        <RoleCard
          title="Pesanan Warga"
          icon={ListPlus}
          className="lg:col-span-4"
          aside={<span className="v12-chip is-secondary">{orders.length} terbaru</span>}
        >
          {orders.length === 0 ? (
            <V12EmptyCompact
              icon={ListPlus}
              title="Belum ada pesanan"
              description="Pesanan tabung dari warga akan muncul di sini untuk diverifikasi lalu diantar."
              action={{ label: "Buka lacak pengantaran", onClick: goTracking }}
            />
          ) : (
            <>
              {orders.slice(0, 3).map((order) => (
                <OrderRow key={order.id} order={order} />
              ))}
              <button type="button" className="v12-cta-inline self-start" onClick={goTracking}>
                Lacak pengantaran
              </button>
            </>
          )}
        </RoleCard>

        <RoleCard
          title="Transaksi Terbaru"
          icon={ReceiptText}
          className="lg:col-span-4"
          aside={<span className="v12-chip is-primary">{transactions.length} terbaru</span>}
        >
          {transactions.length === 0 ? (
            <V12EmptyCompact
              icon={ReceiptText}
              title="Belum ada transaksi"
              description="Catat penjualan atau pengeluaran harian agar kas pangkalan tercatat rapi."
              action={{ label: "Catat transaksi baru", onClick: goNew }}
            />
          ) : (
            <>
              {transactions.slice(0, 4).map((tx) => (
                <TransactionRow key={tx.id} tx={tx} />
              ))}
              <button type="button" className="v12-cta-inline self-start" onClick={() => navigate("/app/transactions")}>
                Semua transaksi
              </button>
            </>
          )}
        </RoleCard>
      </div>
    </>
  );
}


function WargaOverview({ dashboard }: { dashboard?: DashboardOverview }) {
  const navigate = useNavigate();
  const hero = dashboard?.hero;
  const user = dashboard?.user;
  const quota = dashboard?.quota;
  const quotaTotal = Math.max(0, Number(quota?.total ?? user?.monthly_subsidy_quota) || 0);
  const quotaUsed = Math.max(0, Number(quota?.used ?? user?.used_subsidy_quota) || 0);
  const quotaRemaining = Math.max(0, Number(quota?.remaining) || Math.max(0, quotaTotal - quotaUsed));
  const quotaPercent = quotaTotal > 0 ? Math.max(0, Math.min(100, (quotaUsed / quotaTotal) * 100)) : 0;
  const monthlySpent = Math.max(0, Number(hero?.monthly_spent) || 0);
  const incomeTarget = Math.max(0, Number(user?.monthly_income_target) || 0);
  const goals = dashboard?.goals ?? [];
  const orders = dashboard?.recent_orders ?? [];
  const transactions = dashboard?.recent_transactions ?? [];
  const activeOrdersFromList = orders.filter((order) => order.status !== "Selesai" && order.status !== "Dibatalkan").length;
  const activeOrders = Math.max(Number(dashboard?.vitals?.active_orders) || 0, activeOrdersFromList);
  const quotaLabel = quotaTotal > 0 ? `${formatNumber(quotaRemaining)} / ${formatNumber(quotaTotal)} tbg` : "Belum diatur";

  const goOrder = (): void => {
    navigate("/app/transactions?tab=stok");
  };
  const goExpense = (): void => {
    navigate("/app/transactions?action=new&type=expense");
  };
  const goPlanning = (): void => {
    navigate("/app/planning");
  };

  return (
    <>
      <RoleHero
        role="warga"
        ariaLabel="Ringkasan Rumah Tangga"
        eyebrow={ROLE_META.warga.eyebrow}
        title={dashboard?.greeting ? dashboard.greeting.replace(/,.*/, ".") : "Rumah Tangga"}
        description={`${user?.full_name ? `${user.full_name}. ` : ""}Pantau sisa kuota subsidi, belanja LPG bulan ini, pesanan tabung, dan target dana keluarga.`}
        metrics={
          <>
            <HeroMetric
              icon={Home}
              label="Sisa Kuota Subsidi"
              value={quotaLabel}
              note={quotaTotal > 0 ? `Terpakai ${formatNumber(quotaUsed)} tabung` : "Kuota belum diterbitkan"}
            />
            <HeroMetric icon={Wallet} label="Belanja Bulan Ini" value={formatRupiah(monthlySpent)} note="Total belanja LPG" />
            <HeroMetric
              icon={Target}
              label="Target Bulanan"
              value={incomeTarget > 0 ? formatRupiah(incomeTarget) : "Belum ada"}
              note="Target pemasukan keluarga"
            />
            <HeroMetric icon={PackageCheck} label="Pesanan Aktif" value={formatNumber(activeOrders)} note="Sedang diproses / diantar" />
          </>
        }
        actions={[
          { label: "Pesan Tabung", icon: PackageCheck, onClick: goOrder, solid: true },
          { label: "Catat Belanja", icon: Minus, onClick: goExpense },
          { label: "Atur Target", icon: Target, onClick: goPlanning },
        ]}
      >
        {quotaTotal > 0 ? (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-white/65">
              <span>Kuota subsidi LPG 3 kg bulan ini</span>
              <span className="v12-tabular">
                {formatNumber(quotaUsed)} / {formatNumber(quotaTotal)} tabung terpakai
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full max-w-md overflow-hidden rounded-full bg-white/10">
              <span
                className="block h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400"
                style={{ width: `${quotaPercent}%` }}
              />
            </div>
          </div>
        ) : (
          <p className="text-[10px] font-medium text-white/55">
            Kuota subsidi belum diatur. Hubungi petugas pangkalan untuk melengkapi data rumah tangga.
          </p>
        )}
      </RoleHero>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <RoleCard
          title="Kuota & Belanja"
          icon={Wallet}
          className="lg:col-span-5"
          aside={
            <span className={cn("v12-chip", quotaTotal > 0 ? "is-primary" : "")}>
              {quotaTotal > 0 ? `Sisa ${formatNumber(quotaRemaining)} tbg` : "Kuota belum ada"}
            </span>
          }
        >
          {quotaTotal <= 0 && monthlySpent <= 0 && transactions.length === 0 ? (
            <V12EmptyCompact
              icon={Wallet}
              title="Belum ada catatan belanja"
              description="Kuota subsidi dan total belanja LPG bulan ini akan tampil setelah ada aktivitas atau kuota diterbitkan."
              action={{ label: "Pesan tabung", onClick: goOrder }}
            />
          ) : (
            <>
              {quotaTotal > 0 ? (
                <div className="rounded-xl border border-[var(--v12-border-subtle)] bg-[var(--v12-surface-chip)] px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[var(--v12-text-primary)]">
                    <span>Kuota subsidi terpakai</span>
                    <span className="v12-tabular">{Math.round(quotaPercent)}%</span>
                  </div>
                  <div className="mt-1.5">
                    <ProgressBar percent={quotaPercent} label={`Kuota subsidi terpakai ${Math.round(quotaPercent)}%`} />
                  </div>
                  <p className="v12-tabular mt-1.5 text-[10px] font-medium text-[var(--v12-text-muted)]">
                    {formatNumber(quotaUsed)} terpakai · {formatNumber(quotaRemaining)} sisa dari {formatNumber(quotaTotal)} tabung
                  </p>
                </div>
              ) : null}
              <ThinRow label="Belanja LPG bulan ini" value={formatRupiah(monthlySpent)} tone={monthlySpent > 0 ? "down" : "neutral"} />
              {transactions.length > 0 ? (
                <>
                  {transactions.slice(0, 2).map((tx) => (
                    <TransactionRow key={tx.id} tx={tx} />
                  ))}
                  <button type="button" className="v12-cta-inline self-start" onClick={() => navigate("/app/transactions")}>
                    Riwayat belanja
                  </button>
                </>
              ) : (
                <V12EmptyCompact
                  icon={ReceiptText}
                  title="Belum ada transaksi belanja"
                  description="Catat pembelian tabung atau isi ulang agar total belanja bulan ini terpantau."
                  action={{ label: "Catat belanja", onClick: goExpense }}
                />
              )}
            </>
          )}
        </RoleCard>

        <RoleCard
          title="Pesanan Saya"
          icon={PackageCheck}
          className="lg:col-span-4"
          aside={<span className="v12-chip is-secondary">{orders.length} terbaru</span>}
        >
          {orders.length === 0 ? (
            <V12EmptyCompact
              icon={PackageCheck}
              title="Belum ada pesanan"
              description="Pesan tabung dari pangkalan terdekat; status pengantaran bisa dipantau di sini."
              action={{ label: "Pesan tabung", onClick: goOrder }}
            />
          ) : (
            <>
              {orders.slice(0, 3).map((order) => (
                <OrderRow key={order.id} order={order} />
              ))}
              <button type="button" className="v12-cta-inline self-start" onClick={() => navigate("/app/tracking")}>
                Lacak pengantaran
              </button>
            </>
          )}
        </RoleCard>

        <RoleCard
          title="Target Keluarga"
          icon={Target}
          className="lg:col-span-3"
          aside={<span className="v12-chip">{goals.length} target</span>}
        >
          {goals.length === 0 ? (
            <V12EmptyCompact
              icon={Target}
              title="Belum ada target keluarga"
              description="Buat target dana keluarga agar simulasi penghematan lebih terarah."
              action={{ label: "Buat target", onClick: goPlanning }}
            />
          ) : (
            <>
              {goals.slice(0, 3).map((goal) => (
                <GoalRow key={goal.id} goal={goal} />
              ))}
              <button type="button" className="v12-cta-inline self-start" onClick={goPlanning}>
                Kelola target
              </button>
            </>
          )}
        </RoleCard>
      </div>
    </>
  );
}


/**
 * RoleOverviewPanel — isi Ringkasan `/app` yang benar-benar berbeda per peran:
 * admin (konsolidasi & audit), petugas (kasir, stok, pesanan), warga (kuota,
 * belanja, pesanan). Semua angka berasal dari data live; tanpa data setiap
 * bagian menampilkan empty state ringkas dengan CTA, tanpa angka seed.
 */
export function RoleOverviewPanel({ role, dashboard, loading, failed, onRetry }: RoleOverviewPanelProps) {
  const meta = ROLE_META[role];

  if (!dashboard && loading) {
    return (
      <section
        className="v12-glass-card v12-carte v12-card-3d flex items-center gap-3 p-5"
        role="status"
        aria-live="polite"
        aria-label={`Memuat ringkasan ${meta.label}`}
      >
        <span className="v12-empty-icon" aria-hidden="true">
          <Activity className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-extrabold text-[var(--v12-text-primary)]">
            Memuat ringkasan {meta.label}…
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-[var(--v12-text-muted)]">
            Menyiapkan data live ruang kerja {meta.workspace}.
          </p>
        </div>
      </section>
    );
  }

  if (!dashboard && failed) {
    return (
      <V12EmptyCompact
        icon={CircleAlert}
        title={`Data live ${meta.label} belum termuat`}
        description="Server belum mengirim ringkasan ruang kerja. Periksa koneksi lalu coba lagi."
        action={{ label: "Coba lagi", onClick: onRetry, solid: true }}
        layout="row"
      />
    );
  }

  if (role === "admin") return <AdminOverview dashboard={dashboard} />;
  if (role === "petugas") return <PetugasOverview dashboard={dashboard} />;
  return <WargaOverview dashboard={dashboard} />;
}
