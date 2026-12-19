import gsap from "gsap";
import { Activity, Radio, Wifi } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { SlotOdometer } from "../../components/v12/V12Counters";
import { useV12Dashboard } from "../../hooks/useV12Dashboard";
import { prefersReducedMotion } from "../../hooks/useV12Transition";
import { cn } from "../../lib/format";
import {
  buildV12Live,
  createSimulatedFeedEvent,
  createSimulatedIncrement,
  formatNumberId,
  V12_FEED_CATEGORY_LABEL,
  type V12FeedCategory,
  type V12FeedItem,
  type V12LiveNode,
} from "../../lib/v12Data";
import type { V12PageProps } from "./pageProps";

const VIEW_W = 800;
const VIEW_H = 550;
const HUB = { x: 400, y: 275 } as const;
/** Feed selalu tepat 10 baris terlihat; event simulasi baru menggeser baris tertua keluar. */
const MAX_FEED_ROWS = 10;

const FEED_DOT_COLOR: Record<V12FeedCategory, string> = {
  order: "var(--v12-accent-primary)",
  payment: "var(--v12-accent-secondary)",
  restock: "var(--v12-accent-tertiary)",
  delivery: "var(--v12-accent-primary)",
  alert: "var(--v12-accent-warning)",
};

/* -------------------------------------------------------------------------- */
/* Radial hub-and-spoke network map (SVG rings/spokes/packets + HTML overlay)  */
/* -------------------------------------------------------------------------- */

interface DataPacket {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  radius: number;
  duration: number;
  delay: number;
}

function RadarMap({
  nodes,
  nodeOrders,
  pulseId,
  revealVersion,
}: {
  nodes: V12LiveNode[];
  nodeOrders: number[];
  pulseId: string | null;
  revealVersion: number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const packetsRef = useRef<SVGGElement>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);

  const packets = useMemo<DataPacket[]>(() => {
    const list: DataPacket[] = [];
    nodes.forEach((node, nodeIndex) => {
      const count = nodeIndex % 2 === 0 ? 2 : 1;
      for (let slot = 0; slot < count; slot += 1) {
        list.push({
          id: `${node.id}-${slot}`,
          fromX: node.x,
          fromY: node.y,
          toX: HUB.x,
          toY: HUB.y,
          radius: slot === 0 ? 4.2 : 3,
          duration: 2.3 + ((nodeIndex * 3 + slot * 5) % 7) * 0.33,
          delay: 0.25 + nodeIndex * 0.24 + slot * 1.15,
        });
      }
    });
    return list;
  }, [nodes]);

  /* Gliding data packets from each satellite node into the hub */
  useEffect(() => {
    const group = packetsRef.current;
    if (!group) return;
    const els = Array.from(group.querySelectorAll<SVGCircleElement>(".v12-radar-packet"));
    if (!els.length) return;

    const resetPackets = (): void => {
      for (const el of els) {
        gsap.set(el, {
          attr: { cx: Number(el.dataset.fromX ?? HUB.x), cy: Number(el.dataset.fromY ?? HUB.y) },
          opacity: 0,
        });
      }
    };

    if (prefersReducedMotion()) {
      resetPackets();
      return;
    }

    const timelines: gsap.core.Timeline[] = [];
    for (const el of els) {
      const fromX = Number(el.dataset.fromX ?? HUB.x);
      const fromY = Number(el.dataset.fromY ?? HUB.y);
      const toX = Number(el.dataset.toX ?? HUB.x);
      const toY = Number(el.dataset.toY ?? HUB.y);
      const duration = Math.max(1.2, Number(el.dataset.duration ?? 2.6));
      const delay = Math.max(0, Number(el.dataset.delay ?? 0.3));
      gsap.set(el, { attr: { cx: fromX, cy: fromY }, opacity: 0 });
      const timeline = gsap.timeline({ repeat: -1, repeatDelay: 0.55, delay });
      timeline
        .to(el, { opacity: 1, duration: 0.2 }, 0)
        .to(el, { attr: { cx: toX, cy: toY }, duration, ease: "none" }, 0)
        .to(el, { opacity: 0, duration: 0.22 }, Math.max(0, duration - 0.22))
        .set(el, { attr: { cx: fromX, cy: fromY }, opacity: 0 });
      timelines.push(timeline);
    }

    return () => {
      for (const timeline of timelines) timeline.kill();
      resetPackets();
    };
  }, [packets, revealVersion]);

  /* Reveal: hub pops then node markers stagger in */
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const nodeEls = Array.from(wrap.querySelectorAll<HTMLElement>(".v12-radar-node"));
    const hubEl = wrap.querySelector<HTMLElement>(".v12-radar-hub");
    if (prefersReducedMotion()) {
      gsap.set([...nodeEls, ...(hubEl ? [hubEl] : [])], { clearProps: "transform,opacity" });
      return;
    }
    const timeline = gsap.timeline();
    if (hubEl) {
      timeline.fromTo(hubEl, { scale: 0.55, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.7, ease: "back.out(1.7)", clearProps: "transform,opacity" }, 0.12);
    }
    if (nodeEls.length) {
      timeline.fromTo(
        nodeEls,
        { scale: 0.3, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.55, ease: "back.out(2.2)", stagger: 0.065, clearProps: "transform,opacity" },
        0.28,
      );
    }
    return () => {
      timeline.kill();
      gsap.set([...nodeEls, ...(hubEl ? [hubEl] : [])], { clearProps: "transform,opacity" });
    };
  }, [nodes, revealVersion]);

  const hoveredIndex = hoverId ? nodes.findIndex((node) => node.id === hoverId) : -1;
  const hoveredNode = hoveredIndex >= 0 ? nodes[hoveredIndex] ?? null : null;
  const hoveredOrders = hoveredNode ? nodeOrders[hoveredIndex] ?? hoveredNode.orders : 0;
  const hubLeft = `${(HUB.x / VIEW_W) * 100}%`;
  const hubTop = `${(HUB.y / VIEW_H) * 100}%`;

  return (
    <div ref={wrapRef} className="v12-radar-wrap">
      <svg
        className="v12-radar-svg"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Peta jaringan distribusi radial ELPIJI-X: satu agen utama dan tujuh cabang aktif"
      >
        <defs>
          <radialGradient id="v12-radar-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--v12-accent-primary)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--v12-accent-primary)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Concentric radar rings */}
        {[78, 142, 206, 272].map((radius, index) => (
          <circle
            key={radius}
            cx={HUB.x}
            cy={HUB.y}
            r={radius}
            className={cn("v12-radar-ring", index % 2 === 1 && "is-solid")}
          />
        ))}
        <circle className="v12-radar-pulse" cx={HUB.x} cy={HUB.y} r={110} />
        <circle className="v12-radar-pulse is-delayed" cx={HUB.x} cy={HUB.y} r={172} />
        <circle cx={HUB.x} cy={HUB.y} r={112} fill="url(#v12-radar-halo)" />

        {/* Spokes (highlighted when the branch is hovered or just received data) */}
        {nodes.map((node) => {
          const hot = hoverId === node.id || pulseId === node.id;
          return (
            <line
              key={`spoke-${node.id}`}
              x1={node.x}
              y1={node.y}
              x2={HUB.x}
              y2={HUB.y}
              className={cn("v12-radar-spoke", hot && "is-hot")}
            />
          );
        })}

        {/* Animated data packets */}
        <g ref={packetsRef} aria-hidden="true">
          {packets.map((packet) => (
            <circle
              key={packet.id}
              className="v12-radar-packet"
              r={packet.radius}
              cx={packet.fromX}
              cy={packet.fromY}
              data-from-x={packet.fromX}
              data-from-y={packet.fromY}
              data-to-x={packet.toX}
              data-to-y={packet.toY}
              data-duration={packet.duration}
              data-delay={packet.delay}
              opacity={0}
            />
          ))}
        </g>
      </svg>

      {/* Central hub overlay */}
      <div className="v12-radar-hub" style={{ left: hubLeft, top: hubTop }} aria-hidden="true">
        <span className="v12-radar-hub-ring" />
        <span className="v12-radar-hub-core">
          <strong>Agen Utama</strong>
          <span>ELPIJI-X HUB</span>
        </span>
      </div>

      {/* Satellite branch nodes */}
      {nodes.map((node, index) => {
        const orders = nodeOrders[index] ?? node.orders;
        const hot = hoverId === node.id || pulseId === node.id;
        return (
          <button
            key={node.id}
            type="button"
            className={cn("v12-radar-node translate-x-0", hot && "is-hot")}
            style={{ left: `${(node.x / VIEW_W) * 100}%`, top: `${(node.y / VIEW_H) * 100}%` }}
            aria-label={`${node.name}: ${formatNumberId(orders)} tabung aktif`}
            onPointerEnter={() => setHoverId(node.id)}
            onPointerLeave={() => setHoverId(null)}
            onFocus={() => setHoverId(node.id)}
            onBlur={() => setHoverId((current) => (current === node.id ? null : current))}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setHoverId((current) => (current === node.id ? null : node.id));
              }
            }}
          >
            <span className="v12-radar-node-halo" aria-hidden="true" />
            <span className="v12-radar-node-dot" aria-hidden="true" />
            <span className="v12-radar-node-label">{node.name}</span>
          </button>
        );
      })}

      {/* Node tooltip */}
      {hoveredNode ? (
        <div
          className={cn("v12-radar-tip", hoveredNode.y < 190 && "is-below")}
          role="tooltip"
          style={{ left: `${(hoveredNode.x / VIEW_W) * 100}%`, top: `${(hoveredNode.y / VIEW_H) * 100}%` }}
        >
          <strong>{hoveredNode.name}</strong>
          <span>Cabang aktif · sinkron real-time</span>
          <b>{formatNumberId(hoveredOrders)} tabung / pesanan aktif</b>
        </div>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* PAGE                                                                         */
/* -------------------------------------------------------------------------- */

export function LivePage({ search, revealVersion }: V12PageProps) {
  const dashboard = useV12Dashboard();
  const live = useMemo(() => buildV12Live(dashboard.data), [dashboard.data]);

  const [activeCount, setActiveCount] = useState(live.activeCount);
  const [nodeOrders, setNodeOrders] = useState<number[]>(() => live.nodes.map((node) => node.orders));
  const [feed, setFeed] = useState<V12FeedItem[]>(live.feed);
  const [pulse, setPulse] = useState<{ id: string; token: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lastFreshIdRef = useRef<string | null>(null);

  /* Reset + schedule live ticker (3–5s) and feed events (4–6s) */
  useEffect(() => {
    setActiveCount(live.activeCount);
    setNodeOrders(live.nodes.map((node) => node.orders));
    setFeed(live.feed);
    setPulse(null);
    setPaused(false);
    pausedRef.current = false;
    lastFreshIdRef.current = null;

    let tickTimer: number | undefined;
    let feedTimer: number | undefined;
    let tickSeq = 0;
    let feedSeq = 0;

    const scheduleTick = (): void => {
      const delay = 3000 + Math.random() * 2000;
      tickTimer = window.setTimeout(() => {
        if (typeof document === "undefined" || document.visibilityState === "visible") {
          tickSeq += 1;
          const increment = createSimulatedIncrement(tickSeq + revealVersion * 31);
          const targetNode = live.nodes[increment.nodeIndex];
          setActiveCount((current) => current + increment.delta);
          setNodeOrders((prev) => {
            if (prev.length === 0) return prev;
            const next = [...prev];
            const index = increment.nodeIndex % next.length;
            next[index] = (next[index] ?? 0) + increment.delta;
            return next;
          });
          if (targetNode) setPulse({ id: targetNode.id, token: Date.now() + tickSeq });
        }
        scheduleTick();
      }, delay);
    };

    const scheduleFeed = (): void => {
      const delay = 4200 + Math.random() * 2200;
      feedTimer = window.setTimeout(() => {
        if (!pausedRef.current && (typeof document === "undefined" || document.visibilityState === "visible")) {
          feedSeq += 1;
          const fresh = createSimulatedFeedEvent();
          setFeed((prev) => [
            { ...fresh, id: `${fresh.id}-${feedSeq}` },
            ...prev.map((item) => (item.fresh ? { ...item, fresh: false } : item)),
          ].slice(0, MAX_FEED_ROWS));
        }
        scheduleFeed();
      }, delay);
    };

    scheduleTick();
    scheduleFeed();

    return () => {
      if (tickTimer) window.clearTimeout(tickTimer);
      if (feedTimer) window.clearTimeout(feedTimer);
    };
  }, [live, revealVersion]);

  /* Clear the node pulse highlight shortly after a tick */
  useEffect(() => {
    if (!pulse) return;
    const timer = window.setTimeout(() => setPulse((current) => (current?.token === pulse.token ? null : current)), 1600);
    return () => window.clearTimeout(timer);
  }, [pulse]);

  /* Feed rows: initial stagger reveal per visit */
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const rows = Array.from(list.querySelectorAll<HTMLElement>(".v12-feed-row"));
    if (!rows.length) return;
    if (prefersReducedMotion()) {
      gsap.set(rows, { clearProps: "transform,opacity" });
      return;
    }
    const tween = gsap.fromTo(
      rows,
      { y: 14, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.5, ease: "power3.out", stagger: 0.045, delay: 0.3, clearProps: "transform,opacity" },
    );
    return () => {
      tween.kill();
      gsap.set(rows, { clearProps: "transform,opacity" });
    };
  }, [revealVersion]);

  /* Feed rows: slide the newest simulated event in at the top */
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const freshRow = list.querySelector<HTMLElement>(".v12-feed-row.is-fresh");
    if (!freshRow) return;
    const freshId = freshRow.dataset.feedId ?? null;
    if (!freshId || freshId === lastFreshIdRef.current) return;
    lastFreshIdRef.current = freshId;
    if (prefersReducedMotion()) return;
    const tween = gsap.fromTo(
      freshRow,
      { y: -18, opacity: 0, scale: 0.97 },
      { y: 0, opacity: 1, scale: 1, duration: 0.55, ease: "power3.out", clearProps: "transform,opacity" },
    );
    return () => {
      tween.kill();
      gsap.set(freshRow, { clearProps: "transform,opacity" });
    };
  }, [feed]);

  const query = search.trim().toLowerCase();
  const filteredFeed = useMemo(() => {
    if (!query) return feed;
    return feed.filter((item) =>
      [item.text, item.branch, V12_FEED_CATEGORY_LABEL[item.category], item.time].join(" ").toLowerCase().includes(query),
    );
  }, [feed, query]);

  const handleFeedEnter = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.pointerType === "touch") return;
    pausedRef.current = true;
    setPaused(true);
  };

  const handleFeedLeave = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.pointerType === "touch") return;
    pausedRef.current = false;
    setPaused(false);
  };

  const handleFeedPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.pointerType !== "touch") return;
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
  };

  return (
    <section className="space-y-5" aria-label="Halaman Pantauan Live">
      <div className="v12-stage-3d grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT — live counter + radial network map */}
        <article className="v12-carte v12-card-3d v12-glass-card min-w-0 p-5 sm:p-6 lg:col-span-8">
          <div className="v12-card-head">
            <div className="min-w-0">
              <p className="v12-card-label">Pantauan Operasional</p>
              <h2 className="v12-card-title">Radar Jaringan ELPIJI-X</h2>
            </div>
            <span className="v12-live-badge">
              <span className="v12-live-dot" aria-hidden="true" />
              LIVE
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-x-3 gap-y-2">
            <div className="min-w-0 text-[34px] font-black leading-none tracking-[-0.04em] sm:text-[42px]" style={{ color: "var(--v12-text-primary)" }}>
              <SlotOdometer value={activeCount} replayKey={revealVersion} duration={0.85} delay={0.15} />
            </div>
            <span className="v12-chip is-primary mb-1">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              pesanan aktif
            </span>
            <span className="v12-chip is-secondary mb-1">
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              1 hub · 7 cabang
            </span>
            <span className="v12-chip mb-1">
              <Wifi className="h-3.5 w-3.5" style={{ color: "var(--v12-accent-primary)" }} aria-hidden="true" />
              {live.live ? "Sinkron API live" : "Simulasi Aurora"}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] font-medium" style={{ color: "var(--v12-text-muted)" }}>
            Penghitung naik otomatis tiap 3–5 detik. Paket data menyala dari tiap cabang menuju Agen Utama; arahkan kursor ke cabang untuk melihat koneksi dan jumlah tabung aktif.
          </p>

          <div className="mt-5">
            <RadarMap nodes={live.nodes} nodeOrders={nodeOrders} pulseId={pulse?.id ?? null} revealVersion={revealVersion} />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] font-bold" style={{ color: "var(--v12-text-muted)" }}>
            <span className="inline-flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-full" style={{ background: "var(--v12-anchor-start)" }} aria-hidden="true" />
              Agen Utama ELPIJI-X
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-full" style={{ background: "var(--v12-accent-secondary)" }} aria-hidden="true" />
              7 cabang satelit
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="inline-block h-2 w-2 rounded-full" style={{ background: "var(--v12-accent-primary)" }} aria-hidden="true" />
              Paket pesanan &amp; pembayaran real-time
            </span>
          </div>
        </article>

        {/* RIGHT — real-time activity feed */}
        <article className="v12-carte v12-card-3d v12-glass-card flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-4">
          <div className="v12-card-head">
            <div className="min-w-0">
              <p className="v12-card-label">Aktivitas</p>
              <h2 className="v12-card-title">Feed Real-Time</h2>
            </div>
            <span className={cn("v12-chip", !paused && "is-primary")}>
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ background: paused ? "var(--v12-text-muted)" : "var(--v12-accent-primary)" }}
                aria-hidden="true"
              />
              {paused ? "Dijeda" : "Mengalir"}
            </span>
          </div>
          <p className="v12-card-sub">
            {query ? (
              <>
                Hasil pencarian <strong style={{ color: "var(--v12-accent-secondary)" }}>“{search.trim()}”</strong> · {filteredFeed.length} aktivitas
              </>
            ) : (
              "10 aktivitas terbaru dari seluruh cabang. Arahkan kursor ke feed untuk menjeda; ketuk pada layar sentuh."
            )}
          </p>

          <div
            ref={listRef}
            className="v12-feed-list mt-3"
            onPointerEnter={handleFeedEnter}
            onPointerLeave={handleFeedLeave}
            onPointerDown={handleFeedPointerDown}
          >
            {filteredFeed.length > 0 ? (
              filteredFeed.map((item) => (
                <div
                  key={item.id}
                  data-feed-id={item.id}
                  className={cn("v12-feed-row", item.fresh && "is-fresh")}
                >
                  <span className="v12-feed-dot" style={{ background: FEED_DOT_COLOR[item.category] }} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="v12-feed-title">{item.text}</p>
                    <p className="v12-feed-meta">
                      <span className="v12-chip" style={{ padding: "1px 7px", fontSize: 9 }}>
                        {V12_FEED_CATEGORY_LABEL[item.category]}
                      </span>
                      <span>{item.branch}</span>
                      <span className="v12-feed-time">{item.time}</span>
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="v12-empty">
                <Activity className="h-6 w-6" style={{ color: "var(--v12-accent-primary)" }} aria-hidden="true" />
                <p>Tidak ada aktivitas yang cocok dengan “{search.trim()}”.</p>
                <p style={{ fontWeight: 500 }}>Coba kata kunci cabang seperti “Plaju”, “QRIS”, atau “restock”.</p>
              </div>
            )}
          </div>

          <p className="mt-3 text-[10px] font-semibold" style={{ color: "var(--v12-text-muted)" }}>
            {paused
              ? "Feed dijeda selama kursor berada di atas daftar."
              : "Aktivitas simulasi baru masuk otomatis tiap beberapa detik."}
          </p>
        </article>
      </div>
    </section>
  );
}
