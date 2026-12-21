import gsap from "gsap";
import { Activity } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { SlotOdometer } from "../../../components/v12/V12Counters";
import { cn } from "../../../lib/format";
import {
  formatNumberId,
  NOVA_LIVE_CENTER,
  type NovaLiveNode,
  type NovaLiveNodeId,
} from "../../v12Data";
import { V12EmptyCompact } from "../EmptyCompact";

const VIEW_W = 800;
const VIEW_H = 500;
const HUB = NOVA_LIVE_CENTER;

type LabelSide = "left" | "right" | "top";

/** Penempatan label keluar dari hub supaya nama wilayah tidak pernah bertumpuk. */
const LABEL_SIDE: Record<NovaLiveNodeId, LabelSide> = {
  kemuning: "left",
  sukarami: "top",
  "ilir-timur": "right",
  kalidoni: "right",
  plaju: "right",
  "seberang-ulu": "left",
  jakabaring: "left",
};

const STOCK_LABEL: Record<NovaLiveNode["stock"], string> = {
  safe: "Stok Aman",
  low: "Menipis",
};

interface LivePulse {
  nodeId: NovaLiveNodeId;
  token: number;
}

interface LiveNetworkMapProps {
  nodes: NovaLiveNode[];
  liveCount: number;
  revealVersion: number;
  paused: boolean;
  onTogglePause: (paused: boolean) => void;
  hoverNodeId: NovaLiveNodeId | null;
  lockedNodeId: NovaLiveNodeId | null;
  onHoverNode: (nodeId: NovaLiveNodeId | null) => void;
  onLockNode: (nodeId: NovaLiveNodeId) => void;
  pulse: LivePulse | null;
  query: string;
  motionReduced: boolean;
}

/**
 * LiveNetworkMap — radar hub-and-spoke NOVA V12.
 * Satu agen utama + satelit wilayah, spoke menggambar dari hub, paket data
 * berjalan ke hub, dan chip frosted menampilkan distrik/count/stok/timestamp.
 */
export function LiveNetworkMap({
  nodes,
  liveCount,
  revealVersion,
  paused,
  onTogglePause,
  hoverNodeId,
  lockedNodeId,
  onHoverNode,
  onLockNode,
  pulse,
  query,
  motionReduced,
}: LiveNetworkMapProps) {
  const navigate = useNavigate();
  const stageRef = useRef<HTMLDivElement>(null);
  const ambientRef = useRef<SVGGElement>(null);
  const burstRef = useRef<SVGGElement>(null);
  const impactRef = useRef<SVGCircleElement>(null);
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;

  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const apply = (width: number, height: number): void => {
      if (width <= 0 || height <= 0) return;
      const scale = Math.min(width / VIEW_W, height / VIEW_H);
      setCanvasSize({
        width: Math.max(1, Math.round(VIEW_W * scale)),
        height: Math.max(1, Math.round(VIEW_H * scale)),
      });
    };

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      apply(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(stage);
    const rect = stage.getBoundingClientRect();
    apply(rect.width, rect.height);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const group = ambientRef.current;
    if (!group) return;
    const packets = Array.from(group.querySelectorAll<SVGGElement>(".v12-live-packet"));
    if (motionReduced) {
      gsap.set(packets, { opacity: 0 });
      return;
    }
    const currentNodes = nodesRef.current;
    const timelines: gsap.core.Timeline[] = [];
    packets.forEach((packet, index) => {
      const node = currentNodes[(index * 3 + 1) % Math.max(1, currentNodes.length)] ?? currentNodes[0];
      if (!node) return;
      const duration = 2.45 + index * 0.4;
      gsap.set(packet, { x: node.x, y: node.y, opacity: 0 });
      const timeline = gsap.timeline({
        repeat: -1,
        repeatDelay: 1.15 + index * 0.55,
        delay: 0.35 + index * 1.15,
      });
      timeline
        .to(packet, { opacity: 1, duration: 0.18 }, 0)
        .to(packet, { x: HUB.x, y: HUB.y, duration, ease: "none" }, 0)
        .to(packet, { opacity: 0, duration: 0.2 }, Math.max(0.1, duration - 0.2))
        .set(packet, { x: node.x, y: node.y, opacity: 0 });
      timelines.push(timeline);
    });

    return () => {
      for (const timeline of timelines) timeline.kill();
      gsap.set(packets, { opacity: 0 });
    };
  }, [revealVersion, motionReduced]);

  useEffect(() => {
    const group = burstRef.current;
    if (!group) return;
    if (motionReduced || !pulse) {
      gsap.set(group, { opacity: 0 });
      return;
    }
    const node = nodesRef.current.find((item) => item.id === pulse.nodeId);
    if (!node) return;

    const timeline = gsap.timeline();
    gsap.set(group, { x: node.x, y: node.y, opacity: 1 });
    timeline
      .to(group, { x: HUB.x, y: HUB.y, duration: 1.12, ease: "power1.inOut" }, 0)
      .to(group, { opacity: 0, duration: 0.18 }, 1.02);

    if (impactRef.current) {
      gsap.fromTo(
        impactRef.current,
        { scale: 0.45, opacity: 0.8 },
        { scale: 1.9, opacity: 0, duration: 0.6, ease: "power2.out", delay: 1.02 },
      );
    }

    return () => {
      timeline.kill();
      gsap.killTweensOf(group);
      gsap.set(group, { opacity: 0 });
    };
  }, [pulse, motionReduced]);

  const normalizedQuery = query.trim().toLowerCase();
  const activeNode =
    nodes.find((node) => node.id === (hoverNodeId ?? lockedNodeId)) ?? null;
  const pulseNode = pulse ? nodes.find((node) => node.id === pulse.nodeId) ?? null : null;
  const canvasStyle: CSSProperties | undefined =
    canvasSize.width > 0 ? { width: canvasSize.width, height: canvasSize.height } : undefined;

  if (nodes.length === 0) {
    return (
      <article
        className="v12-glass-card v12-carte v12-card-3d v12-card-compact p-4 sm:p-5 flex flex-col gap-3 relative overflow-hidden"
        aria-label="Radar jaringan distribusi ELPIJI-X"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--v12-text-muted)]" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--v12-text-muted)]">
                Aktif Sekarang
              </span>
            </div>
            <p className="mt-1 text-[34px] font-extrabold leading-[1.14] tracking-tight text-[var(--v12-text-primary)]">
              0
            </p>
            <p className="mt-1 text-[11px] font-medium text-[var(--v12-text-muted)]">
              Belum ada aktivitas live dari wilayah layanan.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[var(--v12-surface-track)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--v12-text-secondary)]">
            0 Wilayah
          </span>
        </div>

        <V12EmptyCompact
          icon={Activity}
          title="Belum ada aktivitas live"
          description="Radar wilayah akan tampil setelah ada transaksi atau pesanan yang tercatat di sistem."
          action={{
            label: "Catat transaksi",
            onClick: () => navigate("/app/transactions?action=new&type=income"),
          }}
        />
      </article>
    );
  }

  return (
    <article
      className="v12-glass-card v12-carte v12-card-3d flex-1 min-h-[430px] sm:min-h-[520px] p-5 sm:p-6 flex flex-col relative overflow-hidden"
      aria-label="Radar jaringan distribusi ELPIJI-X"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <span className="v12-live-beacon-ping absolute inline-flex h-full w-full rounded-full bg-[var(--v12-accent-primary)]" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--v12-accent-primary)] shadow-[0_0_10px_var(--v12-accent-primary-glow)]" />
            </span>
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--v12-text-muted)]">
              Aktif Sekarang
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-end gap-2.5">
            <SlotOdometer
              value={liveCount}
              replayKey={revealVersion}
              duration={1.35}
              className="text-[40px] sm:text-[48px] font-extrabold tracking-tight text-[var(--v12-text-primary)] leading-[1.14]"
              ariaLabel={`${formatNumberId(liveCount)} pesanan aktif`}
            />
          </div>

          <p className="mt-1 text-[11px] font-medium text-[var(--v12-text-muted)]">
            {nodes.length > 0
              ? "Distribusi tabung aktif dari wilayah layanan."
              : "Belum ada aktivitas live dari wilayah layanan."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          {nodes.length > 0 ? (
            <div className="v12-live-toggle" role="group" aria-label="Kontrol simulasi live">
              <button
                type="button"
                className={cn("v12-live-toggle-btn translate-x-0", !paused && "is-active")}
                onClick={() => onTogglePause(false)}
                aria-pressed={!paused}
              >
                Live
              </button>
              <button
                type="button"
                className={cn("v12-live-toggle-btn translate-x-0", paused && "is-active")}
                onClick={() => onTogglePause(true)}
                aria-pressed={paused}
              >
                Jeda
              </button>
            </div>
          ) : null}
          <span className="inline-flex items-center rounded-full bg-[var(--v12-surface-track)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--v12-text-secondary)]">
            {nodes.length} Wilayah
          </span>
        </div>
      </div>

      <div ref={stageRef} className="relative mt-3 flex flex-1 flex-col min-h-[300px]">
        {nodes.length === 0 ? (
          <div
            className="flex flex-1 min-h-[300px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--v12-border-subtle)] bg-[var(--v12-surface-track)]/40 px-6 text-center"
            role="status"
            aria-live="polite"
          >
            <p className="text-[14px] font-extrabold text-[var(--v12-text-primary)]">
              Belum ada aktivitas live
            </p>
            <p className="max-w-[320px] text-[11px] font-medium leading-relaxed text-[var(--v12-text-muted)]">
              Radar wilayah akan tampil setelah ada transaksi atau pesanan yang tercatat.
            </p>
          </div>
        ) : (
        <div className="v12-live-canvas" style={canvasStyle}>
          <div className="v12-live-ambient" aria-hidden="true" />

          <svg
            className="absolute inset-0 h-full w-full"
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={`Satu agen utama dan ${nodes.length} wilayah satelit dengan paket data menuju hub`}
          >
            <defs>
              <linearGradient id="v12LiveHubGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="var(--v12-accent-primary)" />
                <stop offset="100%" stopColor="var(--v12-accent-secondary)" />
              </linearGradient>
            </defs>

            <g className="v12-live-crosshair" aria-hidden="true">
              <line x1={120} y1={HUB.y} x2={680} y2={HUB.y} />
              <line x1={HUB.x} y1={34} x2={HUB.x} y2={466} />
            </g>

            {[78, 148, 216].map((radius) => (
              <circle key={radius} className="v12-live-ring" cx={HUB.x} cy={HUB.y} r={radius} />
            ))}

            <circle className="v12-live-sonar" cx={HUB.x} cy={HUB.y} r={216} />

            {nodes.map((node, index) => {
              const isDim = normalizedQuery.length > 0 && !node.name.toLowerCase().includes(normalizedQuery);
              const isHot = hoverNodeId === node.id || lockedNodeId === node.id;
              return (
                <line
                  key={`${revealVersion}-${node.id}`}
                  className={cn(
                    "v12-live-spoke",
                    !motionReduced && "v12-live-spoke-draw",
                    isHot && "is-hot",
                  )}
                  x1={HUB.x}
                  y1={HUB.y}
                  x2={node.x}
                  y2={node.y}
                  pathLength={1}
                  style={{
                    animationDelay: motionReduced ? undefined : `${index * 60}ms`,
                    opacity: isDim ? 0.35 : undefined,
                  }}
                />
              );
            })}

            <g ref={ambientRef} aria-hidden="true">
              {[0, 1].map((index) => (
                <g key={index} className="v12-live-packet" opacity={0}>
                  <circle className="v12-live-packet-halo" r={8} />
                  <circle className="v12-live-packet-core" r={3.8} />
                </g>
              ))}
            </g>

            <g ref={burstRef} className="v12-live-packet is-burst" opacity={0} aria-hidden="true">
              <circle className="v12-live-packet-halo" r={8} />
              <circle className="v12-live-packet-core" r={3.8} />
            </g>

            {pulseNode ? (
              <circle
                key={`node-ping-${pulse?.token ?? 0}`}
                className="v12-live-node-ping"
                cx={pulseNode.x}
                cy={pulseNode.y}
                r={18}
                aria-hidden="true"
              />
            ) : null}

            <circle ref={impactRef} className="v12-live-impact" cx={HUB.x} cy={HUB.y} r={18} opacity={0} aria-hidden="true" />

            <circle cx={HUB.x} cy={HUB.y} r={30} fill="var(--v12-accent-primary-soft)" />
            <circle
              className="v12-live-hub-ring"
              cx={HUB.x}
              cy={HUB.y}
              r={20}
              fill="var(--v12-surface-card-strong)"
              stroke="var(--v12-accent-primary)"
              strokeWidth={1.6}
            />
            <circle cx={HUB.x} cy={HUB.y} r={14} fill="url(#v12LiveHubGrad)" />
            <circle cx={HUB.x} cy={HUB.y} r={4} fill="var(--v12-text-inverse)" opacity={0.9} />
            <text className="v12-live-hub-label" x={HUB.x} y={HUB.y + 38} textAnchor="middle">
              Agen Utama
            </text>
            <text className="v12-live-hub-sub" x={HUB.x} y={HUB.y + 51} textAnchor="middle">
              ELPIJI-X HUB
            </text>
          </svg>

          {nodes.map((node, index) => {
            const isDim = normalizedQuery.length > 0 && !node.name.toLowerCase().includes(normalizedQuery);
            const isHot = hoverNodeId === node.id || lockedNodeId === node.id;
            const isLocked = lockedNodeId === node.id;
            const side = LABEL_SIDE[node.id];
            return (
              <button
                key={node.id}
                type="button"
                className={cn(
                  "v12-live-node translate-x-0",
                  `is-${node.tone}`,
                  isDim && "is-dim",
                  isHot && "is-hot",
                  isLocked && "is-locked",
                  !motionReduced && "v12-live-node-enter",
                )}
                style={{
                  left: `${(node.x / VIEW_W) * 100}%`,
                  top: `${(node.y / VIEW_H) * 100}%`,
                  animationDelay: motionReduced ? undefined : `${240 + index * 60}ms`,
                }}
                data-v12-live-node={node.id}
                aria-label={`${node.name}: ${formatNumberId(node.orders)} pesanan aktif, ${STOCK_LABEL[node.stock]}, ${node.lastEvent}`}
                aria-pressed={isLocked}
                onPointerEnter={() => onHoverNode(node.id)}
                onPointerLeave={() => onHoverNode(null)}
                onFocus={() => onHoverNode(node.id)}
                onBlur={() => onHoverNode(null)}
                onClick={() => onLockNode(node.id)}
              >
                <span className="v12-live-node-pop">
                  <span className="v12-live-node-halo" aria-hidden="true" />
                  <span className="v12-live-node-dot" aria-hidden="true" />
                </span>
                <span className={cn("v12-live-node-label", `is-${side}`)} aria-hidden="true">
                  <strong>{node.name}</strong>
                  <em>{formatNumberId(node.orders)}</em>
                </span>
              </button>
            );
          })}

          {activeNode ? (
            <div className="v12-live-chip" role="status" aria-live="polite">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-extrabold leading-tight text-[var(--v12-text-primary)]">
                  {activeNode.name}
                </p>
                <span className={cn("v12-live-stock", activeNode.stock === "low" ? "is-low" : "is-safe")}>
                  {STOCK_LABEL[activeNode.stock]}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] font-semibold text-[var(--v12-text-secondary)]">
                {formatNumberId(activeNode.orders)} pesanan aktif
              </p>
              <p className="mt-1 text-[10px] font-medium text-[var(--v12-text-muted)]">
                Pembaruan {activeNode.lastEvent}
                {lockedNodeId === activeNode.id ? " · Terkunci" : ""}
              </p>
            </div>
          ) : null}
        </div>
        )}
      </div>
    </article>
  );
}
