import { AlertTriangle, Crosshair, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { FeatureCollection, LineString } from "geojson";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { CylinderOrder, OrderTrackingPoint } from "../../types";

const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const TRAIL_SOURCE = "elpijix-tracking-trail";
const TRAIL_CASING_LAYER = "elpijix-tracking-trail-casing";
const TRAIL_LAYER = "elpijix-tracking-trail-line";
const ETA_SOURCE = "elpijix-tracking-eta";
const ETA_LAYER = "elpijix-tracking-eta-line";
const LOAD_TIMEOUT_MS = 15_000;
/** Titik tengah default: pangkalan agen utama ELPIJI-X Rayhan (Palembang). */
const DEFAULT_CENTER: [number, number] = [104.7544846, -2.9903155];

export type TrackingPickMode = "destination" | "courier" | null;

interface DeliveryTrackingMapProps {
  order: CylinderOrder;
  points: OrderTrackingPoint[];
  pickMode: TrackingPickMode;
  onPick: (latitude: number, longitude: number) => void;
  busy?: boolean;
}

interface MapMarkerLike {
  setLngLat(coords: [number, number]): MapMarkerLike;
  addTo(map: MapLibreMap): MapMarkerLike;
  remove(): void;
}

interface SetDataLike {
  setData(data: FeatureCollection<LineString>): void;
}

type MapStatus = "loading" | "ready" | "error";

function validCoord(lat?: number | null, lon?: number | null): [number, number] | null {
  if (typeof lat !== "number" || typeof lon !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return [lon, lat];
}

function emptyLine(): FeatureCollection<LineString> {
  return { type: "FeatureCollection", features: [] };
}

function lineData(coords: [number, number][]): FeatureCollection<LineString> {
  if (coords.length < 2) return emptyLine();
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: coords },
      },
    ],
  };
}

function setLineSource(map: MapLibreMap, sourceId: string, coords: [number, number][]): void {
  const source = map.getSource(sourceId) as unknown as SetDataLike | undefined;
  if (source && typeof source.setData === "function") source.setData(lineData(coords));
}

const COURIER_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';

function buildPin(kind: "origin" | "destination" | "courier"): {
  element: HTMLDivElement;
  label: HTMLSpanElement;
} {
  const element = document.createElement("div");
  element.className = `tracking-pin tracking-pin-${kind}`;
  element.style.pointerEvents = "none";
  if (kind === "courier") element.innerHTML = COURIER_ICON;
  else element.textContent = kind === "origin" ? "P" : "T";
  const label = document.createElement("span");
  label.className = "tracking-pin-label";
  element.appendChild(label);
  return { element, label };
}

/**
 * DeliveryTrackingMap — peta OpenFreeMap (MapLibre GL JS) untuk pelacakan pengantaran gas.
 * Menampilkan titik pangkalan, titik tujuan warga, posisi kurir terakhir, jejak GPS, dan
 * garis estimasi garis lurus kurir → tujuan. Mode ketuk peta dipakai untuk mengatur tujuan
 * atau mengirim posisi kurir.
 */
export function DeliveryTrackingMap({
  order,
  points,
  pickMode,
  onPick,
  busy = false,
}: DeliveryTrackingMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const maplibreRef = useRef<typeof import("maplibre-gl") | null>(null);
  const markersRef = useRef<{ origin: MapMarkerLike | null; destination: MapMarkerLike | null; courier: MapMarkerLike | null }>({
    origin: null,
    destination: null,
    courier: null,
  });
  const fitStateRef = useRef({ orderId: 0, hasDestination: false, hasCourier: false });
  const [status, setStatus] = useState<MapStatus>("loading");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const pickModeRef = useRef(pickMode);
  pickModeRef.current = pickMode;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const orderRef = useRef(order);
  orderRef.current = order;
  const pointsRef = useRef(points);
  pointsRef.current = points;

  const fitToOrder = useCallback((map: MapLibreMap | null = mapRef.current): void => {
    if (!map) return;
    const currentOrder = orderRef.current;
    const coords: [number, number][] = [];
    const origin = validCoord(currentOrder.origin_lat, currentOrder.origin_lon);
    const destination = validCoord(currentOrder.destination_lat, currentOrder.destination_lon);
    const courier = validCoord(currentOrder.courier_lat, currentOrder.courier_lon);
    if (origin) coords.push(origin);
    if (destination) coords.push(destination);
    if (courier) coords.push(courier);
    for (const point of pointsRef.current) {
      const coord = validCoord(point.latitude, point.longitude);
      if (coord) coords.push(coord);
    }
    const first = coords[0];
    if (!first) {
      map.easeTo({ center: DEFAULT_CENTER, zoom: 11.6, duration: 0 });
      return;
    }
    if (coords.length === 1) {
      map.easeTo({ center: first, zoom: 14.5, duration: 0 });
      return;
    }
    let minLon = first[0];
    let maxLon = first[0];
    let minLat = first[1];
    let maxLat = first[1];
    for (const [lon, lat] of coords) {
      minLon = Math.min(minLon, lon);
      maxLon = Math.max(maxLon, lon);
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
    }
    map.fitBounds(
      [
        [minLon, minLat],
        [maxLon, maxLat],
      ],
      { padding: 56, maxZoom: 15.5, duration: 0 },
    );
  }, []);

  /* Inisialisasi peta sekali per percobaan; sumber & layer garis ditambah setelah style siap. */
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let ready = false;
    let timer = 0;
    let map: MapLibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;

    setStatus("loading");
    setErrorText(null);
    fitStateRef.current = { orderId: 0, hasDestination: false, hasCourier: false };
    markersRef.current = { origin: null, destination: null, courier: null };

    const fail = (message: string): void => {
      if (cancelled || ready) return;
      window.clearTimeout(timer);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      for (const key of ["origin", "destination", "courier"] as const) {
        const marker = markersRef.current[key];
        if (marker) {
          try {
            marker.remove();
          } catch {
            /* marker already detached */
          }
          markersRef.current[key] = null;
        }
      }
      if (map) {
        try {
          map.remove();
        } catch {
          /* MapLibre sudah melepas kanvas saat gagal inisialisasi. */
        }
        map = null;
      }
      if (mapRef.current === map) mapRef.current = null;
      mapRef.current = null;
      setStatus("error");
      setErrorText(message);
    };

    timer = window.setTimeout(() => {
      fail("Peta tidak selesai dimuat. Periksa koneksi internet lalu coba lagi.");
    }, LOAD_TIMEOUT_MS);

    void (async () => {
      try {
        const maplibregl = await import("maplibre-gl");
        if (cancelled) return;

        maplibregl.setWorkerUrl(workerUrl);
        maplibreRef.current = maplibregl;
        map = new maplibregl.Map({
          container,
          style: MAP_STYLE_URL,
          center: DEFAULT_CENTER,
          zoom: 11.4,
          minZoom: 7,
          maxZoom: 18,
          maxPitch: 0,
          cooperativeGestures: true,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          renderWorldCopies: false,
          locale: {
            "CooperativeGesturesHandler.WindowsHelpText": "Tahan Ctrl + scroll untuk zoom peta",
            "CooperativeGesturesHandler.MacHelpText": "Tahan Command + scroll untuk zoom peta",
            "CooperativeGesturesHandler.MobileHelpText": "Gunakan dua jari untuk menggeser peta",
          },
        });
        mapRef.current = map;

        const trackingMap = map;
        trackingMap.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
        trackingMap.addControl(new maplibregl.ScaleControl({ maxWidth: 90, unit: "metric" }), "bottom-left");

        trackingMap.on("error", (event) => {
          if (cancelled || ready) return;
          const sourceId = (event as { sourceId?: string }).sourceId;
          if (!sourceId) {
            fail("Gaya peta OpenFreeMap gagal dimuat. Periksa koneksi internet lalu coba lagi.");
          }
        });

        trackingMap.on("load", () => {
          if (cancelled || !mapRef.current) return;
          ready = true;
          window.clearTimeout(timer);
          trackingMap.addSource(TRAIL_SOURCE, { type: "geojson", data: emptyLine() });
          trackingMap.addSource(ETA_SOURCE, { type: "geojson", data: emptyLine() });
          trackingMap.addLayer({
            id: TRAIL_CASING_LAYER,
            type: "line",
            source: TRAIL_SOURCE,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": "#ffffff",
              "line-width": 8,
              "line-opacity": 0.92,
            },
          });
          trackingMap.addLayer({
            id: TRAIL_LAYER,
            type: "line",
            source: TRAIL_SOURCE,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": "#0284c7",
              "line-width": 4.5,
              "line-opacity": 0.95,
            },
          });
          trackingMap.addLayer({
            id: ETA_LAYER,
            type: "line",
            source: ETA_SOURCE,
            paint: {
              "line-color": "#0f766e",
              "line-width": 2.5,
              "line-opacity": 0.85,
              "line-dasharray": [1.6, 1.6],
            },
          });
          trackingMap.on("click", (event) => {
            if (!pickModeRef.current || busyRef.current) return;
            const lat = event.lngLat.lat;
            const lon = event.lngLat.lng;
            if (Number.isFinite(lat) && Number.isFinite(lon)) onPickRef.current(lat, lon);
          });
          setStatus("ready");
        });

        resizeObserver = new ResizeObserver(() => {
          if (mapRef.current) mapRef.current.resize();
        });
        resizeObserver.observe(container);
      } catch {
        fail("Peta interaktif tidak dapat dimuat di perangkat ini.");
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (resizeObserver) resizeObserver.disconnect();
      for (const key of ["origin", "destination", "courier"] as const) {
        const marker = markersRef.current[key];
        if (marker) {
          try {
            marker.remove();
          } catch {
            /* marker already detached */
          }
          markersRef.current[key] = null;
        }
      }
      if (map) {
        try {
          map.remove();
        } catch {
          /* Pembersihan aman saat komponen berpindah halaman. */
        }
      }
      if (mapRef.current === map) mapRef.current = null;
    };
  }, [attempt]);

  /* Sinkronkan marker, jejak GPS, garis estimasi, dan auto-fit setiap data tracking berubah. */
  useEffect(() => {
    if (status !== "ready") return;
    const map = mapRef.current;
    if (!map) return;

    const origin = validCoord(order.origin_lat, order.origin_lon);
    const destination = validCoord(order.destination_lat, order.destination_lon);
    const directCourier = validCoord(order.courier_lat, order.courier_lon);
    const pointCoords = points
      .map((point) => validCoord(point.latitude, point.longitude))
      .filter((coord): coord is [number, number] => coord !== null);
    const lastPoint = pointCoords[pointCoords.length - 1] ?? null;
    const courier = directCourier ?? lastPoint;

    setLineSource(map, TRAIL_SOURCE, pointCoords);
    setLineSource(
      map,
      ETA_SOURCE,
      order.status === "Diantar" && courier && destination ? [courier, destination] : [],
    );

    const upsertMarker = (
      key: "origin" | "destination" | "courier",
      coord: [number, number] | null,
      labelText: string,
    ): void => {
      const existing = markersRef.current[key];
      if (!coord) {
        if (existing) {
          existing.remove();
          markersRef.current[key] = null;
        }
        return;
      }
      if (!existing) {
        const maplibregl = maplibreRef.current;
        if (!maplibregl) return;
        const { element, label } = buildPin(key);
        label.textContent = labelText;
        const marker = new maplibregl.Marker({ element, anchor: "center" }).setLngLat(coord).addTo(map);
        markersRef.current[key] = marker;
        return;
      }
      existing.setLngLat(coord);
      const pin = (existing as unknown as { getElement?: () => HTMLElement }).getElement?.();
      const label = pin?.querySelector<HTMLSpanElement>(".tracking-pin-label");
      if (label) label.textContent = labelText;
    };

    upsertMarker("origin", origin, order.pangkalan_name || "Pangkalan");
    upsertMarker("destination", destination, "Titik tujuan");
    upsertMarker("courier", courier, order.courier_name || "Kurir");

    const fitState = fitStateRef.current;
    const shouldFit =
      fitState.orderId !== order.id ||
      (Boolean(destination) && !fitState.hasDestination) ||
      (Boolean(courier) && !fitState.hasCourier);
    fitStateRef.current = {
      orderId: order.id,
      hasDestination: Boolean(destination),
      hasCourier: Boolean(courier),
    };
    if (shouldFit) fitToOrder(map);
  }, [fitToOrder, order, points, status]);

  /* Kursor silang saat mode ketuk peta aktif. */
  useEffect(() => {
    if (status !== "ready") return;
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pickMode ? "crosshair" : "";
  }, [pickMode, status]);

  const handleRetry = useCallback((): void => {
    setAttempt((current) => current + 1);
  }, []);

  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
      data-tracking-map-status={status}
    >
      <div
        ref={containerRef}
        className="h-[330px] w-full sm:h-[400px]"
        aria-label={`Peta pelacakan pengantaran pesanan ${order.order_code}`}
      />

      {pickMode ? (
        <div className="pointer-events-none absolute left-3 top-3 z-10 max-w-[calc(100%-5rem)] rounded-full bg-slate-950/85 px-3 py-1.5 text-[10px] font-bold text-white shadow-lg backdrop-blur">
          {busy
            ? "Menyimpan titik..."
            : pickMode === "destination"
              ? "Ketuk peta untuk menetapkan titik tujuan"
              : "Ketuk peta untuk mengirim posisi kurir"}
        </div>
      ) : null}

      {status === "ready" ? (
        <button
          type="button"
          onClick={() => fitToOrder()}
          className="absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/70 bg-white/95 px-3 py-1.5 text-[10px] font-bold text-slate-700 shadow-glass backdrop-blur transition hover:border-emerald-300 hover:text-melon-dark"
          aria-label="Fokuskan peta ke rute pengantaran"
          title="Fokus ke rute"
        >
          <Crosshair className="h-3.5 w-3.5" />
          Fokus
        </button>
      ) : null}

      {status === "loading" ? (
        <div className="absolute inset-0 grid place-items-center bg-white/85 p-6 text-center backdrop-blur-sm">
          <div>
            <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-600" />
            <p className="text-xs font-bold text-slate-700">Memuat peta OpenFreeMap...</p>
            <p className="mt-1 text-[10px] text-slate-500">Menyiapkan lapisan rute & penanda posisi.</p>
          </div>
        </div>
      ) : null}

      {status === "error" ? (
        <div className="absolute inset-0 grid place-items-center bg-white/90 p-6 text-center backdrop-blur-sm">
          <div className="max-w-xs">
            <AlertTriangle className="mx-auto mb-2 h-7 w-7 text-amber-500" />
            <p className="text-xs font-bold text-slate-800">{errorText ?? "Peta tidak dapat dimuat."}</p>
            <p className="mt-1 text-[10px] text-slate-500">
              Data ETA, jarak, dan status pesanan tetap tersedia di bawah peta.
            </p>
            <button type="button" className="btn-secondary mt-3 px-3 py-1.5 text-[11px]" onClick={handleRetry}>
              <RefreshCw className="h-3.5 w-3.5" />
              Coba lagi
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
