import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Crosshair,
  Flag,
  History,
  LocateFixed,
  MapPin,
  PackageCheck,
  Radio,
  RefreshCw,
  Route,
  Satellite,
  Square,
  Truck,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DeliveryTrackingMap, type TrackingPickMode } from "../components/tracking/DeliveryTrackingMap";
import { useInvalidateFinanceData } from "../hooks/useInvalidateFinanceData";
import { api, apiError } from "../lib/api";
import { cn, formatCurrency, formatDateTime, formatNumber } from "../lib/format";
import { useAuthStore } from "../stores/authStore";
import type { CylinderOrder, OrderPage, OrderStatus, OrderTracking } from "../types";

const ACTIVE_STATUSES: OrderStatus[] = ["Menunggu", "Diproses", "Diantar"];
const PROGRESS_STEPS: OrderStatus[] = ["Menunggu", "Diproses", "Diantar", "Selesai"];
const CANCELABLE_STATUSES: OrderStatus[] = ["Menunggu", "Diproses", "Diantar"];
const LIVE_SHARE_INTERVAL_MS = 4000;
const REFRESH_TRACKING_MS = 3000;
const ORDERS_REFRESH_MS = 8000;

const VARIANT_SHORT: Record<string, string> = {
  "LPG 3 kg (Melon)": "Melon 3 kg",
  "Bright Gas 5.5 kg": "Bright Gas 5.5 kg",
  "Elpiji 12 kg": "Elpiji 12 kg",
  "Non-Tabung / Operasional": "Operasional",
};

const STATUS_BADGE: Record<OrderStatus, string> = {
  Menunggu: "border-amber-200 bg-amber-50 text-amber-700",
  Diproses: "border-sky-200 bg-sky-50 text-sky-700",
  Diantar: "border-emerald-200 bg-emerald-50 text-melon-dark",
  Selesai: "border-slate-200 bg-slate-100 text-slate-600",
  Dibatalkan: "border-rose-200 bg-rose-50 text-rose-700",
};

const NEXT_ACTION: Partial<Record<OrderStatus, { label: string; status: OrderStatus }>> = {
  Menunggu: { label: "Proses pesanan", status: "Diproses" },
  Diproses: { label: "Mulai antar", status: "Diantar" },
  Diantar: { label: "Selesaikan", status: "Selesai" },
};

interface FeedbackMessage {
  tone: "ok" | "error";
  text: string;
}

function geoSupported(): boolean {
  return typeof navigator !== "undefined" && "geolocation" in navigator;
}

function geoErrorMessage(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) {
    return "Izin lokasi ditolak. Aktifkan izin lokasi browser atau gunakan tombol ketuk peta.";
  }
  if (error.code === error.POSITION_UNAVAILABLE) {
    return "Lokasi perangkat tidak tersedia. Coba lagi atau gunakan tombol ketuk peta.";
  }
  if (error.code === error.TIMEOUT) {
    return "Waktu permintaan lokasi habis. Coba lagi atau gunakan tombol ketuk peta.";
  }
  return "Lokasi perangkat tidak dapat dibaca.";
}

function MetricTile({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Clock3;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3">
      <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[.12em] text-slate-400">
        <Icon className="h-3.5 w-3.5 text-melon-dark" />
        {label}
      </p>
      <p className="mt-1.5 truncate text-sm font-black text-slate-900" title={value}>
        {value}
      </p>
      <p className="mt-0.5 truncate text-[10px] text-slate-500" title={hint}>
        {hint}
      </p>
    </div>
  );
}

/**
 * TrackingPage — pelacakan pengantaran gas live untuk admin, petugas, dan warga.
 * Warga memantau posisi kurir + ETA dan dapat menetapkan titik tujuan; petugas/admin
 * memproses pesanan, mulai antar, dan membagikan posisi kurir nyata (GPS/ketuk peta).
 * Tanpa data pesanan halaman menampilkan zero-state, tanpa posisi atau riwayat palsu.
 */
export function TrackingPage() {
  const role = useAuthStore((state) => state.user?.role) ?? "warga";
  const operator = role === "admin" || role === "petugas";
  const queryClient = useQueryClient();
  const invalidateFinance = useInvalidateFinanceData();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedId = Number(searchParams.get("order") ?? "");

  const [selectedId, setSelectedId] = useState<number | null>(() =>
    Number.isFinite(requestedId) && requestedId > 0 ? requestedId : null,
  );
  const [pickMode, setPickMode] = useState<TrackingPickMode>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<FeedbackMessage | null>(null);
  const [liveSharing, setLiveSharing] = useState(false);
  const [liveNote, setLiveNote] = useState<string | null>(null);

  const ordersQuery = useQuery({
    queryKey: ["orders"],
    queryFn: async () => (await api.get<OrderPage>("/api/orders", { params: { page_size: 100 } })).data,
    refetchInterval: ORDERS_REFRESH_MS,
  });
  const orders = useMemo(() => ordersQuery.data?.items ?? [], [ordersQuery.data]);

  const autoSelectedId = useMemo(() => {
    const preferred =
      orders.find((item) => item.status === "Diantar") ??
      orders.find((item) => ACTIVE_STATUSES.includes(item.status)) ??
      orders[0];
    return preferred?.id ?? null;
  }, [orders]);

  useEffect(() => {
    if (selectedId === null && autoSelectedId !== null) setSelectedId(autoSelectedId);
  }, [autoSelectedId, selectedId]);

  useEffect(() => {
    if (Number.isFinite(requestedId) && requestedId > 0) setSelectedId(requestedId);
  }, [requestedId]);

  const effectiveSelectedId = orders.some((item) => item.id === selectedId) ? selectedId : autoSelectedId;
  const selectedOrder: CylinderOrder | null =
    orders.find((item) => item.id === effectiveSelectedId) ?? null;

  const trackingQuery = useQuery({
    queryKey: ["order-tracking", effectiveSelectedId],
    queryFn: async () =>
      (await api.get<OrderTracking>(`/api/orders/${effectiveSelectedId}/tracking`)).data,
    enabled: effectiveSelectedId !== null,
    refetchInterval: (query) => {
      const status = query.state.data?.order.status;
      return status && ACTIVE_STATUSES.includes(status) ? REFRESH_TRACKING_MS : false;
    },
  });
  const tracking =
    trackingQuery.data && trackingQuery.data.order.id === effectiveSelectedId
      ? trackingQuery.data
      : null;
  const order = tracking?.order ?? selectedOrder;
  const points = tracking?.points ?? [];
  const currentOrderId = order?.id ?? null;
  const currentOrderStatus = order?.status ?? null;

  useEffect(() => {
    setPickMode(null);
    setLiveSharing(false);
    setLiveNote(null);
    setMessage(null);
  }, [effectiveSelectedId]);

  useEffect(() => {
    if (currentOrderStatus === "Selesai" || currentOrderStatus === "Dibatalkan") {
      setPickMode(null);
      setLiveSharing(false);
      setLiveNote(null);
    } else if (currentOrderStatus && currentOrderStatus !== "Diantar") {
      setLiveSharing(false);
      if (pickMode === "courier") setPickMode(null);
    }
  }, [currentOrderStatus, pickMode]);

  /* Saat mode berbagi GPS aktif: kirim posisi perangkat maksimal sekali per ±4 detik. */
  useEffect(() => {
    if (!liveSharing) return;
    if (currentOrderId === null || currentOrderStatus !== "Diantar" || !operator) {
      setLiveSharing(false);
      return;
    }
    if (!geoSupported()) {
      setLiveSharing(false);
      setLiveNote("Browser ini tidak mendukung GPS/lokasi. Gunakan tombol Kirim titik peta.");
      return;
    }
    const orderId = currentOrderId;
    let cancelled = false;
    let inFlight = false;
    let lastSentAt = 0;
    setLiveNote("Mencari sinyal GPS perangkat...");
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (cancelled) return;
        const now = Date.now();
        if (inFlight || now - lastSentAt < LIVE_SHARE_INTERVAL_MS) return;
        inFlight = true;
        lastSentAt = now;
        const { latitude, longitude, accuracy } = position.coords;
        void api
          .post<OrderTracking>(`/api/orders/${orderId}/location`, {
            latitude,
            longitude,
            accuracy_m: Number.isFinite(accuracy)
              ? Math.max(0, Math.round(accuracy * 10) / 10)
              : null,
          })
          .then((response) => {
            if (cancelled) return;
            queryClient.setQueryData(["order-tracking", orderId], response.data);
            setLiveNote("Lokasi langsung terkirim. Warga melihat posisi kurir terbaru di peta.");
          })
          .catch((caught: unknown) => {
            if (!cancelled) setLiveNote(apiError(caught));
          })
          .finally(() => {
            inFlight = false;
          });
      },
      (geoError) => {
        if (!cancelled) setLiveNote(geoErrorMessage(geoError));
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    );
    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [liveSharing, operator, currentOrderId, currentOrderStatus, queryClient]);

  const refreshAfterOrderChange = async (): Promise<void> => {
    await invalidateFinance();
    await queryClient.invalidateQueries({ queryKey: ["order-tracking"] });
  };

  const saveDestination = async (latitude: number, longitude: number): Promise<void> => {
    if (!order) return;
    const orderId = order.id;
    setActionBusy("destination");
    setMessage(null);
    try {
      const { data } = await api.post<OrderTracking>(`/api/orders/${orderId}/destination`, {
        latitude,
        longitude,
      });
      queryClient.setQueryData(["order-tracking", orderId], data);
      await invalidateFinance();
      setPickMode(null);
      setMessage({ tone: "ok", text: "Titik tujuan pengantaran diperbarui." });
    } catch (caught) {
      setMessage({ tone: "error", text: apiError(caught) });
    } finally {
      setActionBusy(null);
    }
  };

  const shareLocation = async (
    latitude: number,
    longitude: number,
    accuracy: number | null,
  ): Promise<boolean> => {
    if (!order) return false;
    const orderId = order.id;
    setActionBusy("location");
    setMessage(null);
    try {
      const { data } = await api.post<OrderTracking>(`/api/orders/${orderId}/location`, {
        latitude,
        longitude,
        accuracy_m: accuracy !== null && Number.isFinite(accuracy)
          ? Math.max(0, Math.round(accuracy * 10) / 10)
          : null,
      });
      queryClient.setQueryData(["order-tracking", orderId], data);
      setPickMode(null);
      setMessage({
        tone: "ok",
        text: "Posisi kurir terkirim. Warga dapat melihat posisi terbaru di peta.",
      });
      return true;
    } catch (caught) {
      setMessage({ tone: "error", text: apiError(caught) });
      return false;
    } finally {
      setActionBusy(null);
    }
  };

  const advanceOrder = async (target: OrderStatus): Promise<void> => {
    if (!order) return;
    setActionBusy("advance");
    setMessage(null);
    try {
      await api.patch(`/api/orders/${order.id}/status`, { status: target });
      await refreshAfterOrderChange();
      setMessage({
        tone: "ok",
        text:
          target === "Diantar"
            ? "Pesanan mulai diantar. Bagikan GPS kurir agar warga bisa melacak posisinya."
            : target === "Selesai"
              ? "Pesanan selesai. Stok pangkalan dan kas sudah disinkronkan."
              : `Status pesanan menjadi ${target}.`,
      });
    } catch (caught) {
      setMessage({ tone: "error", text: apiError(caught) });
    } finally {
      setActionBusy(null);
    }
  };

  const cancelOrder = async (): Promise<void> => {
    if (!order) return;
    setActionBusy("cancel");
    setMessage(null);
    try {
      await api.post(`/api/orders/${order.id}/cancel`);
      await refreshAfterOrderChange();
      setMessage({ tone: "ok", text: "Pesanan dibatalkan." });
    } catch (caught) {
      setMessage({ tone: "error", text: apiError(caught) });
    } finally {
      setActionBusy(null);
    }
  };

  const locateDevice = (kind: "destination" | "courier"): void => {
    if (!order) return;
    if (!geoSupported()) {
      setMessage({
        tone: "error",
        text: "Browser ini tidak mendukung GPS/lokasi. Gunakan ketuk peta untuk memilih titik.",
      });
      return;
    }
    setActionBusy(kind === "destination" ? "destination" : "location");
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        if (kind === "destination") void saveDestination(latitude, longitude);
        else void shareLocation(latitude, longitude, accuracy);
      },
      (geoError) => {
        setActionBusy(null);
        setMessage({ tone: "error", text: geoErrorMessage(geoError) });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const handlePick = (latitude: number, longitude: number): void => {
    if (!pickMode || actionBusy) return;
    if (pickMode === "destination") void saveDestination(latitude, longitude);
    else void shareLocation(latitude, longitude, null);
  };

  const selectOrder = (id: number): void => {
    setSelectedId(id);
    setPickMode(null);
    setLiveSharing(false);
    setLiveNote(null);
    setMessage(null);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("order", String(id));
        return next;
      },
      { replace: true },
    );
  };

  const toggleLiveSharing = (): void => {
    setMessage(null);
    setLiveNote(null);
    setLiveSharing((current) => !current);
  };

  const cancelAllowed =
    order !== null &&
    CANCELABLE_STATUSES.includes(order.status) &&
    (operator || order.status === "Menunggu" || order.status === "Diproses");
  const nextAction = order ? NEXT_ACTION[order.status] : undefined;
  const busy = actionBusy !== null;
  const activeCount = orders.filter((item) => ACTIVE_STATUSES.includes(item.status)).length;
  const progressIndex = order ? PROGRESS_STEPS.indexOf(order.status) : -1;
  const distanceSourceText =
    tracking?.distance_source === "courier"
      ? "Dari posisi GPS kurir"
      : tracking?.distance_source === "pangkalan"
        ? "Dari pangkalan (kurir belum kirim GPS)"
        : order?.status === "Selesai"
          ? "Pesanan sudah selesai"
          : order?.status === "Dibatalkan"
            ? "Pesanan dibatalkan"
            : order?.status === "Diantar"
              ? order.destination_lat == null || order.destination_lon == null
                ? "Titik tujuan belum ditetapkan"
                : "Menunggu data tracking..."
              : "Tersedia saat pesanan diantar";

  return (
    <div className="space-y-5" data-testid="tracking-page">
      <section className="relative overflow-hidden rounded-3xl border border-emerald-300/30 bg-gradient-to-br from-slate-950 via-emerald-950 to-sky-950 p-5 text-white shadow-lift sm:p-6">
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              "radial-gradient(circle at 12% 16%, rgba(16,185,129,.28), transparent 38%), radial-gradient(circle at 86% 20%, rgba(56,189,248,.24), transparent 42%)",
          }}
          aria-hidden="true"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-emerald-200/80">
              Pelacakan pengantaran live
            </p>
            <h2 className="mt-1 text-2xl font-black tracking-[-.02em] sm:text-3xl">
              {operator ? "Antar gas, warga lihat posisinya langsung." : "Lihat posisi pengantaran gas Anda."}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-emerald-50/80">
              {operator
                ? "Proses pesanan warga, mulai antar, lalu bagikan GPS kurir dari perangkat atau ketuk peta. Warga memantau posisi, jarak, dan ETA di peta OpenFreeMap."
                : "Pilih pesanan Anda, atur titik tujuan di peta atau lewat GPS, lalu pantau posisi kurir, jejak perjalanan, jarak, dan estimasi tibanya."}
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/40 bg-emerald-400/15 px-3 py-1.5 text-[10px] font-bold text-emerald-100">
              <Radio className="h-3.5 w-3.5" />
              Pembaruan live · {REFRESH_TRACKING_MS / 1000} dtk
            </span>
            <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-semibold text-emerald-50/90">
              {orders.length} pesanan · {activeCount} aktif
            </span>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
        <aside className="card p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.14em] text-slate-400">
                Daftar pesanan
              </p>
              <h3 className="text-base font-black text-slate-950">
                {operator ? "Semua pesanan warga" : "Pesanan saya"}
              </h3>
            </div>
            <button
              type="button"
              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:text-slate-900"
              onClick={() => void ordersQuery.refetch()}
              aria-label="Muat ulang daftar pesanan"
              title="Muat ulang daftar pesanan"
            >
              <RefreshCw className={cn("h-4 w-4", ordersQuery.isFetching && "animate-spin")} />
            </button>
          </div>

          {ordersQuery.isLoading ? (
            <div className="grid min-h-[180px] place-items-center text-center">
              <div>
                <div className="mx-auto mb-2 h-7 w-7 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-600" />
                <p className="text-xs font-semibold text-slate-500">Memuat pesanan...</p>
              </div>
            </div>
          ) : ordersQuery.isError ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <p className="font-bold">Daftar pesanan belum bisa dimuat.</p>
              <p className="mt-1 text-[11px]">{apiError(ordersQuery.error)}</p>
              <button
                type="button"
                className="btn-secondary mt-2 px-3 py-1.5 text-[11px]"
                onClick={() => void ordersQuery.refetch()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Coba lagi
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-5 text-center">
              <PackageCheck className="mx-auto h-6 w-6 text-slate-300" />
              <p className="mt-2 text-xs font-bold text-slate-700">Belum ada pesanan</p>
              <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                {operator
                  ? "Pesanan warga akan muncul di sini setelah dibuat dari portal warga."
                  : "Pesanan tabung yang Anda buat akan muncul di sini untuk dilacak."}
              </p>
            </div>
          ) : (
            <div className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">
              {orders.map((item) => {
                const selected = item.id === effectiveSelectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectOrder(item.id)}
                    aria-pressed={selected}
                    className={cn(
                      "w-full rounded-2xl border p-3 text-left transition",
                      selected
                        ? "border-emerald-400 bg-emerald-50/80 shadow-glass"
                        : "border-slate-200 bg-white hover:border-emerald-200 hover:bg-emerald-50/40",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-[10px] font-bold text-slate-400">
                        #{item.order_code}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold",
                          STATUS_BADGE[item.status],
                        )}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-black text-slate-900">
                      {item.quantity} × {VARIANT_SHORT[item.cylinder_variant] ?? item.cylinder_variant}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-slate-500">
                      {operator ? `${item.warga_name || "Warga"} · ` : ""}
                      {item.pangkalan_name || "Pangkalan"}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-slate-500">
                      {item.delivery_address}
                    </p>
                    <p className="mt-1 text-[9px] text-slate-400">{formatDateTime(item.created_at)}</p>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <section className="min-w-0 space-y-4">
          {!order ? (
            <div className="card grid min-h-[340px] place-items-center p-8 text-center">
              <div className="max-w-md">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-melon-dark">
                  <Truck className="h-6 w-6" />
                </span>
                <h3 className="mt-3 text-lg font-black text-slate-900">
                  Belum ada pesanan untuk dilacak
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {operator
                    ? "Pelacakan muncul setelah warga membuat pesanan tabung. Minta warga memesan lewat menu Belanja & Pesanan, lalu proses dan mulai antar dari halaman ini."
                    : "Anda belum memiliki pesanan tabung. Buat pesanan di menu Belanja & Pesanan, lalu kembalilah ke sini untuk memantau posisi kurir."}
                </p>
                {!operator ? (
                  <Link to="/app/transactions" className="btn-primary mt-4 px-4 py-2 text-xs">
                    <PackageCheck className="h-4 w-4" />
                    Buka Belanja & Pesanan
                  </Link>
                ) : null}
              </div>
            </div>
          ) : (
            <article className="card overflow-hidden" data-testid="tracking-detail">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">
                    Pesanan #{order.order_code}
                  </p>
                  <h3 className="mt-0.5 text-lg font-black text-slate-950">
                    {order.quantity} tabung {VARIANT_SHORT[order.cylinder_variant] ?? order.cylinder_variant}
                  </h3>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {order.warga_name || "Warga"} · {order.pangkalan_name || "Pangkalan"} ·{" "}
                    {formatCurrency(order.total_price)} · {order.payment_method}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full border px-3 py-1 text-[10px] font-bold",
                      STATUS_BADGE[order.status],
                    )}
                  >
                    {order.status}
                  </span>
                  <button
                    type="button"
                    className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:text-slate-900"
                    onClick={() => void trackingQuery.refetch()}
                    aria-label="Muat ulang tracking pesanan"
                    title="Muat ulang tracking"
                  >
                    <RefreshCw className={cn("h-4 w-4", trackingQuery.isFetching && "animate-spin")} />
                  </button>
                </div>
              </div>

              <div className="space-y-4 p-4 sm:p-5">
                <div className="grid gap-2 text-[11px] sm:grid-cols-2">
                  <div className="rounded-2xl bg-slate-50 px-3 py-2">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      Alamat pengantaran
                    </span>
                    <span className="mt-0.5 block font-semibold text-slate-700">
                      {order.delivery_address}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-slate-50 px-3 py-2">
                    <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      Catatan warga
                    </span>
                    <span className="mt-0.5 block font-semibold text-slate-700">
                      {order.notes || "Tidak ada catatan."}
                    </span>
                  </div>
                </div>

                <DeliveryTrackingMap
                  order={order}
                  points={points}
                  pickMode={pickMode}
                  onPick={handlePick}
                  busy={actionBusy === "destination" || actionBusy === "location"}
                />

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[9px] font-bold text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                    Pangkalan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full bg-rose-600" />
                    Tujuan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full bg-sky-600" />
                    Kurir
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="h-0.5 w-4 rounded bg-teal-700" />
                    Estimasi garis lurus
                  </span>
                  <span className="ml-auto font-medium text-slate-400">
                    Peta OpenFreeMap · estimasi bukan rute jalan
                  </span>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  <MetricTile
                    icon={Clock3}
                    label="Estimasi tiba"
                    value={
                      tracking?.eta_minutes != null
                        ? `± ${formatNumber(tracking.eta_minutes)} menit`
                        : "—"
                    }
                    hint={
                      tracking?.eta_minutes != null && tracking.distance_source
                        ? tracking.distance_source === "courier"
                          ? "Dari GPS kurir ke tujuan"
                          : "Dari pangkalan ke tujuan"
                        : order.status === "Selesai"
                          ? "Pesanan sudah selesai"
                          : order.status === "Dibatalkan"
                            ? "Pesanan dibatalkan"
                            : order.status === "Diantar"
                              ? "Titik tujuan belum ditetapkan"
                              : "Tersedia saat pesanan diantar"
                    }
                  />
                  <MetricTile
                    icon={Route}
                    label="Jarak ke tujuan"
                    value={
                      tracking?.distance_km != null
                        ? `${formatNumber(tracking.distance_km, 2)} km`
                        : "—"
                    }
                    hint={distanceSourceText}
                  />
                  <MetricTile
                    icon={Truck}
                    label="Kurir"
                    value={order.courier_name || "Belum ditugaskan"}
                    hint={
                      order.courier_located_at
                        ? `GPS terakhir ${formatDateTime(order.courier_located_at)}`
                        : order.dispatched_at
                          ? `Mulai antar ${formatDateTime(order.dispatched_at)}`
                          : "Ditugaskan saat mulai antar"
                    }
                  />
                  <MetricTile
                    icon={MapPin}
                    label="GPS kurir"
                    value={
                      order.courier_lat != null && order.courier_lon != null
                        ? `${order.courier_lat.toFixed(5)}, ${order.courier_lon.toFixed(5)}`
                        : "Belum ada"
                    }
                    hint={
                      order.courier_accuracy_m != null
                        ? `Akurasi ± ${formatNumber(order.courier_accuracy_m, 1)} m`
                        : order.courier_lat != null && order.courier_lon != null
                          ? "Dikirim lewat ketuk peta (tanpa akurasi GPS)"
                          : "Belum ada sinyal GPS"
                    }
                  />
                </div>

                {tracking?.eta_note ? (
                  <p className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                    <b className="text-slate-800">Catatan estimasi:</b> {tracking.eta_note}
                  </p>
                ) : null}

                {trackingQuery.isError ? (
                  <p className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    Tracking belum bisa disegarkan: {apiError(trackingQuery.error)}
                  </p>
                ) : null}

                {order.status === "Dibatalkan" ? (
                  <p className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                    <XCircle className="h-4 w-4 shrink-0" />
                    Pesanan dibatalkan. Pelacakan pengantaran tidak berlanjut.
                  </p>
                ) : (
                  <div className="grid grid-cols-4 gap-1.5">
                    {PROGRESS_STEPS.map((step, index) => {
                      const done = index <= progressIndex;
                      const active = index === progressIndex;
                      return (
                        <div
                          key={step}
                          className={cn(
                            "rounded-xl border px-2 py-2 text-center",
                            active
                              ? "border-emerald-300 bg-emerald-50"
                              : done
                                ? "border-emerald-200 bg-emerald-50/50"
                                : "border-slate-200 bg-white",
                          )}
                        >
                          <span
                            className={cn(
                              "mx-auto mb-1 block h-1.5 rounded-full",
                              done ? "bg-melon" : "bg-slate-200",
                            )}
                          />
                          <span
                            className={cn(
                              "text-[9px] font-bold",
                              done ? "text-melon-dark" : "text-slate-400",
                            )}
                          >
                            {step}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {ACTIVE_STATUSES.includes(order.status) ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="mr-auto flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">
                        <Flag className="h-3.5 w-3.5 text-rose-500" />
                        Titik tujuan pengantaran
                      </p>
                      <button
                        type="button"
                        className={cn(
                          "btn-secondary px-3 py-2 text-xs",
                          pickMode === "destination" && "border-rose-300 bg-rose-50 text-rose-700",
                        )}
                        disabled={busy}
                        onClick={() =>
                          setPickMode((current) =>
                            current === "destination" ? null : "destination",
                          )
                        }
                      >
                        <Crosshair className="h-3.5 w-3.5" />
                        {pickMode === "destination"
                          ? "Batal ketuk peta"
                          : order.destination_lat != null && order.destination_lon != null
                            ? "Ubah titik di peta"
                            : "Atur titik di peta"}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary px-3 py-2 text-xs"
                        disabled={busy}
                        onClick={() => locateDevice("destination")}
                      >
                        <LocateFixed className="h-3.5 w-3.5" />
                        Pakai lokasi saya
                      </button>
                    </div>
                    <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
                      {order.destination_lat != null && order.destination_lon != null ? (
                        <>
                          Titik tujuan tersimpan:{" "}
                          <b className="font-mono text-slate-700">
                            {order.destination_lat.toFixed(5)}, {order.destination_lon.toFixed(5)}
                          </b>
                          . Titik dapat dipindahkan selama pesanan masih aktif.
                        </>
                      ) : (
                        "Titik tujuan belum ditetapkan. Ketuk peta atau gunakan lokasi perangkat agar kurir dan estimasi jarak/ETA punya sasaran."
                      )}
                    </p>
                  </div>
                ) : null}

                {operator ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="mr-auto text-[10px] font-bold uppercase tracking-[.14em] text-slate-500">
                        Kontrol petugas
                      </p>
                      {nextAction ? (
                        <button
                          type="button"
                          className="btn-primary px-3 py-2 text-xs"
                          disabled={busy}
                          onClick={() => void advanceOrder(nextAction.status)}
                        >
                          {actionBusy === "advance" ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          ) : nextAction.status === "Diantar" ? (
                            <Truck className="h-3.5 w-3.5" />
                          ) : nextAction.status === "Selesai" ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <PackageCheck className="h-3.5 w-3.5" />
                          )}
                          {nextAction.label}
                        </button>
                      ) : null}
                      {cancelAllowed ? (
                        <button
                          type="button"
                          className="btn-danger px-3 py-2 text-xs"
                          disabled={busy}
                          onClick={() => void cancelOrder()}
                        >
                          {actionBusy === "cancel" ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          Batalkan
                        </button>
                      ) : null}
                    </div>

                    {order.status === "Diantar" ? (
                      <div className="mt-3 space-y-2 rounded-2xl border border-sky-200 bg-white p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            className={cn(
                              "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white shadow-sm transition",
                              liveSharing
                                ? "bg-rose-600 hover:bg-rose-700"
                                : "bg-sky-600 hover:bg-sky-700",
                            )}
                            disabled={busy}
                            onClick={toggleLiveSharing}
                          >
                            {liveSharing ? (
                              <Square className="h-3.5 w-3.5" />
                            ) : (
                              <Radio className="h-3.5 w-3.5" />
                            )}
                            {liveSharing ? "Hentikan GPS langsung" : "Bagikan GPS langsung"}
                          </button>
                          <button
                            type="button"
                            className="btn-secondary px-3 py-2 text-xs"
                            disabled={busy || liveSharing}
                            onClick={() => locateDevice("courier")}
                          >
                            <LocateFixed className="h-3.5 w-3.5" />
                            Kirim GPS sekali
                          </button>
                          <button
                            type="button"
                            className={cn(
                              "btn-secondary px-3 py-2 text-xs",
                              pickMode === "courier" && "border-sky-300 bg-sky-50 text-sky-700",
                            )}
                            disabled={busy}
                            onClick={() =>
                              setPickMode((current) => (current === "courier" ? null : "courier"))
                            }
                          >
                            <Crosshair className="h-3.5 w-3.5" />
                            {pickMode === "courier" ? "Batal ketuk peta" : "Kirim titik peta"}
                          </button>
                        </div>
                        <p className="text-[10px] leading-relaxed text-slate-500">
                          {liveSharing
                            ? `GPS perangkat dibagikan otomatis tiap ± ${LIVE_SHARE_INTERVAL_MS / 1000} detik selama pesanan berstatus Diantar. Biarkan halaman ini tetap terbuka.`
                            : "Bagikan posisi nyata kurir dari GPS perangkat (butuh izin lokasi) atau ketuk peta untuk mengirim satu titik manual."}
                        </p>
                        {liveNote ? (
                          <p className="flex items-start gap-1.5 text-[10px] font-semibold text-sky-700">
                            <Satellite className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            {liveNote}
                          </p>
                        ) : null}
                        {!geoSupported() ? (
                          <p className="text-[10px] font-semibold text-amber-700">
                            Browser ini tidak menyediakan geolocation; gunakan tombol Kirim titik
                            peta.
                          </p>
                        ) : null}
                      </div>
                    ) : order.status === "Menunggu" || order.status === "Diproses" ? (
                      <p className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-white px-3 py-2 text-[10px] leading-relaxed text-slate-500">
                        Mulai antar (status <b>Diantar</b>) untuk membagikan GPS kurir. Warga bisa
                        menetapkan titik tujuan kapan pun sebelum pesanan selesai.
                      </p>
                    ) : null}
                  </div>
                ) : cancelAllowed ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                    <p className="mr-auto text-[10px] leading-relaxed text-slate-500">
                      Pesanan masih bisa dibatalkan sebelum selesai diantar.
                    </p>
                    <button
                      type="button"
                      className="btn-danger px-3 py-2 text-xs"
                      disabled={busy}
                      onClick={() => void cancelOrder()}
                    >
                      {actionBusy === "cancel" ? (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      Batalkan pesanan
                    </button>
                  </div>
                ) : null}

                {message ? (
                  <p
                    className={cn(
                      "rounded-2xl border px-3 py-2 text-xs font-semibold",
                      message.tone === "ok"
                        ? "border-emerald-200 bg-emerald-50 text-melon-dark"
                        : "border-rose-200 bg-rose-50 text-rose-700",
                    )}
                    role="status"
                  >
                    {message.text}
                  </p>
                ) : null}

                {points.length > 0 ? (
                  <details className="rounded-2xl border border-slate-200 bg-white p-3">
                    <summary className="cursor-pointer text-xs font-bold text-slate-700">
                      <History className="mr-1.5 inline h-3.5 w-3.5" />
                      Riwayat posisi kurir ({points.length} titik)
                    </summary>
                    <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto pr-1">
                      {[...points].reverse().map((point, index) => (
                        <li
                          key={`${point.recorded_at}-${index}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-1.5 text-[10px]"
                        >
                          <span className="font-mono text-slate-700">
                            {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
                          </span>
                          <span className="text-slate-400">
                            {point.accuracy_m != null
                              ? `± ${formatNumber(point.accuracy_m, 1)} m · `
                              : ""}
                            {formatDateTime(point.recorded_at)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
            </article>
          )}
        </section>
      </div>
    </div>
  );
}
