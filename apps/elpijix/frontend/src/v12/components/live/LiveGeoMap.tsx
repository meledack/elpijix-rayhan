import { AlertTriangle, Layers, LocateFixed, MapPin, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useNavigate } from "react-router-dom";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { AddLayerObject, Map as MapLibreMap } from "maplibre-gl";
import type { FeatureCollection, LineString, Point } from "geojson";
import { cn } from "../../../lib/format";
import {
  formatNumberId,
  NOVA_LIVE_GEO,
  NOVA_LIVE_HUB_GEO,
  type NovaLiveGeoPoint,
  type NovaLiveNode,
  type NovaLiveNodeId,
} from "../../v12Data";
import { V12EmptyCompact } from "../EmptyCompact";

const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const SPOKE_SOURCE = "v12-live-geo-spokes";
const NODE_SOURCE = "v12-live-geo-nodes";
const HUB_SOURCE = "v12-live-geo-hub";
const SPOKE_LAYER = "v12-live-geo-spoke";
const NODE_LAYER = "v12-live-geo-node";
const HUB_LAYER = "v12-live-geo-hub-core";
const NODE_LABEL_LAYER = "v12-live-geo-node-label";
const SIDE_LABEL_LAYER = "v12-live-geo-node-label-side";
const HUB_LABEL_LAYER = "v12-live-geo-hub-label";
const MAP_PADDING = { top: 54, bottom: 62, left: 46, right: 46 } as const;
const MAP_PADDING_COMPACT = { top: 42, bottom: 46, left: 44, right: 62 } as const;
const COMPACT_MAP_WIDTH = 480;
const LOAD_TIMEOUT_MS = 15_000;
const STOCK_LABEL: Record<NovaLiveNode["stock"], string> = {
  safe: "Stok Aman",
  low: "Menipis",
};
/** Wilayah di sisi barat/tengah yang berdekatan: label ditempatkan di kiri node. */
const SIDE_LABEL_NODES: ReadonlySet<NovaLiveNodeId> = new Set<NovaLiveNodeId>([
  "kemuning",
  "ilir-timur",
  "seberang-ulu",
]);

type SymbolLayerSpec = Extract<AddLayerObject, { type: "symbol" }>;
type NodeLabelLayout = NonNullable<SymbolLayerSpec["layout"]>;
type NodeLabelPaint = NonNullable<SymbolLayerSpec["paint"]>;
type NodeLabelFilter = NonNullable<SymbolLayerSpec["filter"]>;

interface LabelColors {
  textPrimary: string;
  textSecondary: string;
  cardStrong: string;
}

type MapStatus = "loading" | "ready" | "error";
type LngLat = [number, number];

interface LiveGeoMapProps {
  nodes: NovaLiveNode[];
  paused: boolean;
  hoverNodeId: NovaLiveNodeId | null;
  lockedNodeId: NovaLiveNodeId | null;
  onHoverNode: (nodeId: NovaLiveNodeId | null) => void;
  onLockNode: (nodeId: NovaLiveNodeId) => void;
  query: string;
  motionReduced: boolean;
}

function readToken(name: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value.length > 0 ? value : "transparent";
}

function isNodeId(value: unknown): value is NovaLiveNodeId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(NOVA_LIVE_GEO, value);
}

function featureNodeId(feature: { properties?: { id?: unknown } | null } | undefined): NovaLiveNodeId | null {
  const value = feature?.properties?.id;
  return isNodeId(value) ? value : null;
}

function geoPair(point: NovaLiveGeoPoint): LngLat {
  return [point.lon, point.lat];
}

function buildNodesData(nodes: NovaLiveNode[]): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: nodes.map((node) => ({
      type: "Feature",
      id: node.id,
      properties: {
        id: node.id,
        name: node.name,
        ordersLabel: formatNumberId(node.orders),
        tone: node.tone,
        labelSide: SIDE_LABEL_NODES.has(node.id) ? "kiri" : "bawah",
      },
      geometry: {
        type: "Point",
        coordinates: geoPair(NOVA_LIVE_GEO[node.id]),
      },
    })),
  };
}

function buildSpokesData(nodes: NovaLiveNode[]): FeatureCollection<LineString> {
  return {
    type: "FeatureCollection",
    features: nodes.map((node) => ({
      type: "Feature",
      id: node.id,
      properties: { id: node.id },
      geometry: {
        type: "LineString",
        coordinates: [geoPair(NOVA_LIVE_HUB_GEO), geoPair(NOVA_LIVE_GEO[node.id])],
      },
    })),
  };
}

function buildHubData(): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        id: "hub",
        properties: {},
        geometry: {
          type: "Point",
          coordinates: geoPair(NOVA_LIVE_HUB_GEO),
        },
      },
    ],
  };
}

function fitToTerritories(map: MapLibreMap, motionReduced: boolean): void {
  let minLon = NOVA_LIVE_HUB_GEO.lon;
  let maxLon = NOVA_LIVE_HUB_GEO.lon;
  let minLat = NOVA_LIVE_HUB_GEO.lat;
  let maxLat = NOVA_LIVE_HUB_GEO.lat;

  for (const point of Object.values(NOVA_LIVE_GEO)) {
    minLon = Math.min(minLon, point.lon);
    maxLon = Math.max(maxLon, point.lon);
    minLat = Math.min(minLat, point.lat);
    maxLat = Math.max(maxLat, point.lat);
  }

  const compact = map.getContainer().clientWidth < COMPACT_MAP_WIDTH;
  map.fitBounds(
    [
      [minLon, minLat],
      [maxLon, maxLat],
    ],
    {
      padding: compact ? MAP_PADDING_COMPACT : MAP_PADDING,
      maxZoom: 11.6,
      duration: motionReduced ? 0 : 850,
      essential: true,
    },
  );
}

function buildNodeLabelLayer(
  id: string,
  filter: NodeLabelFilter,
  side: "bawah" | "kiri",
  colors: LabelColors,
): SymbolLayerSpec {
  const layout: NodeLabelLayout = {
    "text-field": ["concat", ["get", "name"], "\n", ["get", "ordersLabel"]],
    "text-font": ["Noto Sans Regular"],
    "text-size": 11,
    "text-line-height": 1.18,
    "text-max-width": 7,
    "text-anchor": side === "kiri" ? "right" : "top",
    "text-offset": side === "kiri" ? [-1.25, 0] : [0, 1.45],
    "text-padding": 3,
    "text-allow-overlap": true,
    "text-ignore-placement": false,
  };
  const paint: NodeLabelPaint = {
    "text-color": [
      "case",
      ["boolean", ["feature-state", "locked"], false],
      colors.textPrimary,
      ["boolean", ["feature-state", "hover"], false],
      colors.textPrimary,
      colors.textSecondary,
    ],
    "text-halo-color": colors.cardStrong,
    "text-halo-width": 2,
    "text-halo-blur": 0.3,
    "text-opacity": [
      "case",
      ["boolean", ["feature-state", "dim"], false],
      0.3,
      1,
    ],
  };
  return { id, type: "symbol", source: NODE_SOURCE, filter, layout, paint };
}

/**
 * Tambahkan sumber GeoJSON + layer peta: spoke alur distribusi, node
 * wilayah dengan label anti-tabrakan, dan agen utama di titik pangkalan ELPIJI-X.
 * Semua warna dibaca dari token `--v12-*` saat runtime (tanpa hex di komponen).
 */
function addLiveLayers(map: MapLibreMap, nodes: NovaLiveNode[]): void {
  const primary = readToken("--v12-accent-primary");
  const secondary = readToken("--v12-accent-secondary");
  const tertiary = readToken("--v12-accent-tertiary");
  const warning = readToken("--v12-accent-warning");
  const textPrimary = readToken("--v12-text-primary");
  const textSecondary = readToken("--v12-text-secondary");
  const cardStrong = readToken("--v12-surface-card-strong");
  const labelColors: LabelColors = { textPrimary, textSecondary, cardStrong };

  map.addSource(SPOKE_SOURCE, { type: "geojson", data: buildSpokesData(nodes) });
  map.addSource(NODE_SOURCE, { type: "geojson", data: buildNodesData(nodes) });
  map.addSource(HUB_SOURCE, { type: "geojson", data: buildHubData() });

  map.addLayer({
    id: `${SPOKE_LAYER}-glow`,
    type: "line",
    source: SPOKE_SOURCE,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": primary,
      "line-width": 7,
      "line-blur": 4,
      "line-opacity": [
        "case",
        ["boolean", ["feature-state", "dim"], false],
        0.02,
        ["boolean", ["feature-state", "hot"], false],
        0.24,
        0.12,
      ],
    },
  });

  map.addLayer({
    id: SPOKE_LAYER,
    type: "line",
    source: SPOKE_SOURCE,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": primary,
      "line-dasharray": [1.3, 2.2],
      "line-width": [
        "case",
        ["boolean", ["feature-state", "hot"], false],
        2.4,
        1.5,
      ],
      "line-opacity": [
        "case",
        ["boolean", ["feature-state", "dim"], false],
        0.06,
        ["boolean", ["feature-state", "hot"], false],
        0.84,
        0.52,
      ],
    },
  });

  map.addLayer({
    id: `${NODE_LAYER}-halo`,
    type: "circle",
    source: NODE_SOURCE,
    paint: {
      "circle-radius": [
        "case",
        ["boolean", ["feature-state", "locked"], false],
        19,
        ["boolean", ["feature-state", "hover"], false],
        16,
        12,
      ],
      "circle-color": [
        "match",
        ["get", "tone"],
        "primary",
        primary,
        "secondary",
        secondary,
        "tertiary",
        tertiary,
        "warning",
        warning,
        secondary,
      ],
      "circle-opacity": [
        "case",
        ["boolean", ["feature-state", "dim"], false],
        0.03,
        ["boolean", ["feature-state", "locked"], false],
        0.32,
        ["boolean", ["feature-state", "hover"], false],
        0.28,
        0.18,
      ],
    },
  });

  map.addLayer({
    id: NODE_LAYER,
    type: "circle",
    source: NODE_SOURCE,
    paint: {
      "circle-radius": [
        "case",
        ["boolean", ["feature-state", "locked"], false],
        9,
        ["boolean", ["feature-state", "hover"], false],
        8,
        6.4,
      ],
      "circle-color": [
        "match",
        ["get", "tone"],
        "primary",
        primary,
        "secondary",
        secondary,
        "tertiary",
        tertiary,
        "warning",
        warning,
        secondary,
      ],
      "circle-opacity": [
        "case",
        ["boolean", ["feature-state", "dim"], false],
        0.32,
        1,
      ],
      "circle-stroke-color": cardStrong,
      "circle-stroke-width": 2.4,
      "circle-stroke-opacity": [
        "case",
        ["boolean", ["feature-state", "dim"], false],
        0.45,
        1,
      ],
    },
  });

  map.addLayer(
    buildNodeLabelLayer(NODE_LABEL_LAYER, ["!=", ["get", "labelSide"], "kiri"], "bawah", labelColors),
  );
  map.addLayer(
    buildNodeLabelLayer(SIDE_LABEL_LAYER, ["==", ["get", "labelSide"], "kiri"], "kiri", labelColors),
  );

  map.addLayer({
    id: `${HUB_LAYER}-halo`,
    type: "circle",
    source: HUB_SOURCE,
    paint: {
      "circle-radius": 25,
      "circle-color": primary,
      "circle-opacity": 0.16,
    },
  });

  map.addLayer({
    id: `${HUB_LAYER}-ring`,
    type: "circle",
    source: HUB_SOURCE,
    paint: {
      "circle-radius": 12,
      "circle-color": cardStrong,
      "circle-opacity": 1,
      "circle-stroke-color": primary,
      "circle-stroke-width": 2.2,
    },
  });

  map.addLayer({
    id: HUB_LAYER,
    type: "circle",
    source: HUB_SOURCE,
    paint: {
      "circle-radius": 6.4,
      "circle-color": primary,
      "circle-stroke-color": cardStrong,
      "circle-stroke-width": 2,
    },
  });

  map.addLayer({
    id: HUB_LABEL_LAYER,
    type: "symbol",
    source: HUB_SOURCE,
    layout: {
      "text-field": "AGEN UTAMA\nELPIJI-X HUB",
      "text-font": ["Noto Sans Bold"],
      "text-size": 9.5,
      "text-line-height": 1.15,
      "text-letter-spacing": 0.05,
      "text-offset": [0, 2.2],
      "text-anchor": "top",
      "text-padding": 2,
      "text-allow-overlap": true,
      "text-ignore-placement": false,
    },
    paint: {
      "text-color": textPrimary,
      "text-halo-color": cardStrong,
      "text-halo-width": 2,
    },
  });
}

/**
 * LiveGeoMap — peta vektor OpenFreeMap (MapLibre GL JS) untuk Pantauan Live.
 * Menampilkan agen utama + wilayah layanan dengan alur spoke, label
 * anti-tabrakan, pencarian, serta sorotan dua arah yang sinkron dengan radar,
 * feed aktivitas, dan daftar wilayah di samping peta.
 */
export function LiveGeoMap({
  nodes,
  paused,
  hoverNodeId,
  lockedNodeId,
  onHoverNode,
  onLockNode,
  query,
  motionReduced,
}: LiveGeoMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const navigate = useNavigate();
  const [status, setStatus] = useState<MapStatus>("loading");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const hasNodes = nodes.length > 0;

  const handlersRef = useRef({ onHoverNode, onLockNode });
  handlersRef.current = { onHoverNode, onLockNode };
  const motionReducedRef = useRef(motionReduced);
  motionReducedRef.current = motionReduced;
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;

  const normalizedQuery = query.trim().toLowerCase();
  const activeNode = useMemo(
    () => nodes.find((node) => node.id === (hoverNodeId ?? lockedNodeId)) ?? null,
    [nodes, hoverNodeId, lockedNodeId],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !hasNodes) return;

    let cancelled = false;
    let ready = false;
    let timer = 0;
    let map: MapLibreMap | null = null;
    let resizeObserver: ResizeObserver | null = null;

    setStatus("loading");
    setErrorText(null);

    const fail = (message: string): void => {
      if (cancelled || ready) return;
      window.clearTimeout(timer);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (map) {
        try {
          map.remove();
        } catch {
        }
        map = null;
      }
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
        map = new maplibregl.Map({
          container,
          style: MAP_STYLE_URL,
          center: geoPair(NOVA_LIVE_HUB_GEO),
          zoom: 10.4,
          minZoom: 8,
          maxZoom: 16,
          maxPitch: 0,
          attributionControl: false,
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

        const liveMap = map;
        liveMap.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
        liveMap.addControl(new maplibregl.ScaleControl({ maxWidth: 90, unit: "metric" }), "bottom-left");

        liveMap.on("error", (event) => {
          if (cancelled || ready) return;
          const sourceId = (event as { sourceId?: string }).sourceId;
          if (!sourceId) {
            fail("Gaya peta OpenFreeMap gagal dimuat. Periksa koneksi internet lalu coba lagi.");
          }
        });

        liveMap.on("load", () => {
          if (cancelled || !mapRef.current) return;
          ready = true;
          window.clearTimeout(timer);
          addLiveLayers(liveMap, nodesRef.current);
          fitToTerritories(liveMap, motionReducedRef.current);

          liveMap.on("mousemove", NODE_LAYER, (event) => {
            const nodeId = featureNodeId(event.features?.[0]);
            if (!nodeId) return;
            liveMap.getCanvas().style.cursor = "pointer";
            handlersRef.current.onHoverNode(nodeId);
          });

          liveMap.on("mouseleave", NODE_LAYER, () => {
            liveMap.getCanvas().style.cursor = "";
            handlersRef.current.onHoverNode(null);
          });

          liveMap.on("click", NODE_LAYER, (event) => {
            const nodeId = featureNodeId(event.features?.[0]);
            if (nodeId) handlersRef.current.onLockNode(nodeId);
          });

          liveMap.on("mousemove", HUB_LAYER, () => {
            liveMap.getCanvas().style.cursor = "default";
            handlersRef.current.onHoverNode(null);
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
      if (map) {
        try {
          map.remove();
        } catch {
        }
      }
      if (mapRef.current === map) mapRef.current = null;
    };
  }, [attempt, hasNodes]);

  useEffect(() => {
    if (status !== "ready") return;
    const map = mapRef.current;
    if (!map) return;
    const source = map.getSource(NODE_SOURCE);
    if (source && "setData" in source) {
      (source as { setData: (data: FeatureCollection<Point>) => void }).setData(buildNodesData(nodes));
    }
  }, [nodes, status]);

  useEffect(() => {
    if (status !== "ready") return;
    const map = mapRef.current;
    if (!map) return;

    for (const node of nodes) {
      const dim = normalizedQuery.length > 0 && !node.name.toLowerCase().includes(normalizedQuery);
      const isHover = hoverNodeId === node.id;
      const isLocked = lockedNodeId === node.id;
      map.setFeatureState({ source: NODE_SOURCE, id: node.id }, { hover: isHover, locked: isLocked, dim });
      map.setFeatureState({ source: SPOKE_SOURCE, id: node.id }, { hot: isHover || isLocked, dim });
    }
  }, [nodes, hoverNodeId, lockedNodeId, normalizedQuery, status]);

  const handleResetView = useCallback((): void => {
    const map = mapRef.current;
    if (!map || status !== "ready") return;
    fitToTerritories(map, motionReduced);
  }, [motionReduced, status]);

  const handleRetry = useCallback((): void => {
    setAttempt((current) => current + 1);
  }, []);

  const handleRowEnter = (event: ReactPointerEvent<HTMLButtonElement>, nodeId: NovaLiveNodeId): void => {
    if (event.pointerType === "touch") return;
    onHoverNode(nodeId);
  };

  const handleRowLeave = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (event.pointerType === "touch") return;
    onHoverNode(null);
  };

  if (!hasNodes) {
    return (
      <article
        className="v12-glass-card v12-carte v12-live-geo v12-card-compact lg:col-span-12 min-w-0 p-4 sm:p-5 lg:p-6"
        aria-label="Peta sebaran wilayah ELPIJI-X"
        data-v12-live-map-status="empty"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="v12-live-geo-icon" aria-hidden="true">
              <MapPin className="h-[18px] w-[18px]" strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-extrabold leading-tight tracking-tight text-[var(--v12-text-primary)]">
                  Peta Sebaran Wilayah
                </h2>
                <span className="v12-live-geo-badge">
                  <Layers className="h-3 w-3" strokeWidth={2.4} aria-hidden="true" />
                  OpenFreeMap
                </span>
              </div>
              <p className="mt-1 text-[11px] font-medium leading-relaxed text-[var(--v12-text-muted)]">
                Belum ada data wilayah aktif untuk ditampilkan di peta.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="v12-live-geo-live is-paused">
              <span className="v12-live-geo-live-dot" aria-hidden="true" />
              Belum ada aktivitas
            </span>
            <span className="v12-live-geo-badge">0 Wilayah</span>
          </div>
        </div>

        <div className="mt-4">
          <V12EmptyCompact
            icon={MapPin}
            title="Belum ada wilayah aktif"
            description="Peta vektor wilayah layanan Palembang dan daftar titiknya tampil setelah transaksi atau pesanan warga tercatat."
            action={{ label: "Lacak pengantaran", onClick: () => navigate("/app/tracking") }}
          />
        </div>
      </article>
    );
  }

  return (
    <article
      className="v12-glass-card v12-carte v12-live-geo lg:col-span-12 min-w-0 p-4 sm:p-5 lg:p-6"
      aria-label="Peta sebaran wilayah ELPIJI-X"
      data-v12-live-map-status={status}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="v12-live-geo-icon" aria-hidden="true">
            <MapPin className="h-[18px] w-[18px]" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-extrabold leading-tight tracking-tight text-[var(--v12-text-primary)]">
                Peta Sebaran Wilayah
              </h2>
              <span className="v12-live-geo-badge">
                <Layers className="h-3 w-3" strokeWidth={2.4} aria-hidden="true" />
                OpenFreeMap
              </span>
            </div>
            <p className="mt-1 text-[11px] font-medium leading-relaxed text-[var(--v12-text-muted)]">
              {nodes.length > 0
                ? "Sebaran tabung aktif wilayah Palembang, tersinkron dengan radar dan aktivitas langsung."
                : "Belum ada data wilayah aktif untuk ditampilkan di peta."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("v12-live-geo-live", (paused || nodes.length === 0) && "is-paused")}>
            <span className="v12-live-geo-live-dot" aria-hidden="true" />
            {nodes.length === 0 ? "Belum ada aktivitas" : paused ? "Dijeda" : "Live"}
          </span>
          <span className="v12-live-geo-badge">{nodes.length} Wilayah</span>
        </div>
      </div>

      <div className="v12-live-geo-body">
        <div className="v12-live-geo-frame">
          <div
            ref={containerRef}
            className="v12-live-geo-canvas"
            role="region"
            aria-label="Peta interaktif sebaran wilayah Palembang"
          />
          <div className="v12-live-geo-tint" aria-hidden="true" />

          {status === "ready" ? (
            <>
              <div className="v12-live-geo-legend" aria-hidden="true">
                <span className="v12-live-geo-legend-item">
                  <i className="v12-live-geo-key is-hub" />
                  Agen Utama
                </span>
                <span className="v12-live-geo-legend-item">
                  <i className="v12-live-geo-key is-node" />
                  Wilayah
                </span>
                <span className="v12-live-geo-legend-item is-wide">
                  <i className="v12-live-geo-key is-line" />
                  Alur distribusi
                </span>
              </div>
              <button
                type="button"
                className="v12-live-geo-reset"
                onClick={handleResetView}
                aria-label="Pusatkan peta ke cakupan wilayah"
              >
                <LocateFixed className="h-3.5 w-3.5" strokeWidth={2.3} aria-hidden="true" />
                Pusatkan
              </button>
            </>
          ) : null}

          {status === "loading" ? (
            <div className="v12-live-geo-state" role="status" aria-live="polite">
              <span className="v12-live-geo-spinner" aria-hidden="true" />
              <p className="text-[12px] font-bold text-[var(--v12-text-secondary)]">Memuat peta OpenFreeMap…</p>
              <p className="text-[10px] font-medium text-[var(--v12-text-muted)]">
                {nodes.length > 0
                  ? `Menyiapkan vektor ${nodes.length} titik wilayah layanan.`
                  : "Menyiapkan vektor peta wilayah layanan."}
              </p>
            </div>
          ) : null}

          {status === "error" ? (
            <div className="v12-live-geo-state is-error" role="alert">
              <span className="v12-live-geo-state-icon" aria-hidden="true">
                <AlertTriangle className="h-5 w-5" strokeWidth={2.2} />
              </span>
              <p className="text-[12px] font-bold text-[var(--v12-text-primary)]">Peta belum dapat ditampilkan</p>
              <p className="max-w-[320px] text-center text-[10px] font-medium leading-relaxed text-[var(--v12-text-muted)]">
                {errorText ?? "Terjadi kendala saat memuat peta. Coba muat ulang."}
              </p>
              <button type="button" className="v12-live-geo-retry" onClick={handleRetry}>
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={2.3} aria-hidden="true" />
                Coba lagi
              </button>
            </div>
          ) : null}
        </div>

        <aside className="v12-live-geo-panel" aria-label="Daftar titik wilayah">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--v12-text-muted)]">
              Titik Wilayah
            </p>
            <span className="rounded-full bg-[var(--v12-surface-track)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--v12-text-secondary)]">
              {formatNumberId(nodes.reduce((sum, node) => sum + node.orders, 0))} aktif
            </span>
          </div>

          <div className="v12-live-geo-list">
            {nodes.map((node) => {
              const isDim = normalizedQuery.length > 0 && !node.name.toLowerCase().includes(normalizedQuery);
              const isHot = hoverNodeId === node.id || lockedNodeId === node.id;
              const isLocked = lockedNodeId === node.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  data-v12-live-geo-row={node.id}
                  className={cn(
                    "v12-live-geo-row translate-x-0",
                    `is-${node.tone}`,
                    isHot && "is-hot",
                    isLocked && "is-locked",
                    isDim && "is-dim",
                  )}
                  aria-pressed={isLocked}
                  aria-label={`${node.name}: ${formatNumberId(node.orders)} pesanan aktif, ${STOCK_LABEL[node.stock]}, ${node.lastEvent}`}
                  onPointerEnter={(event) => handleRowEnter(event, node.id)}
                  onPointerLeave={handleRowLeave}
                  onFocus={() => onHoverNode(node.id)}
                  onBlur={() => onHoverNode(null)}
                  onClick={() => onLockNode(node.id)}
                >
                  <span className="v12-live-geo-dot" aria-hidden="true" />
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-[12px] font-bold leading-tight text-[var(--v12-text-primary)]">
                      {node.name}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[10px] font-medium text-[var(--v12-text-muted)]">
                      <span className={cn("v12-live-geo-stock", node.stock === "low" && "is-low")}>
                        {STOCK_LABEL[node.stock]}
                      </span>
                      <span className="truncate">{node.lastEvent}</span>
                    </span>
                  </span>
                  <span className="v12-live-geo-orders v12-tabular" aria-hidden="true">
                    {formatNumberId(node.orders)}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="hidden text-[10px] font-medium leading-relaxed text-[var(--v12-text-muted)] lg:block">
            {activeNode
              ? `${activeNode.name} · ${activeNode.stock === "low" ? "stok menipis" : "stok aman"} · pembaruan ${activeNode.lastEvent}`
              : nodes.length > 0
                ? "Klik wilayah di peta atau daftar untuk mengunci fokus."
                : "Belum ada wilayah untuk dipilih."}
          </p>
        </aside>
      </div>

      <p className="v12-live-geo-credit">
        Peta vektor oleh{" "}
        <a href="https://openfreemap.org" target="_blank" rel="noreferrer noopener">
          OpenFreeMap
        </a>{" "}
        · ©{" "}
        <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer noopener">
          OpenMapTiles
        </a>{" "}
        · Data ©{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer noopener">
          OpenStreetMap
        </a>
      </p>
    </article>
  );
}
