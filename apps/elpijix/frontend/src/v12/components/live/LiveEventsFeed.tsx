import { Activity } from "lucide-react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { useNavigate } from "react-router-dom";
import { cn } from "../../../lib/format";
import {
  NOVA_LIVE_VARIANT_LABEL,
  type NovaLiveEvent,
  type NovaLiveEventVariant,
  type NovaLiveNodeId,
} from "../../v12Data";
import { V12EmptyCompact } from "../EmptyCompact";

const VARIANT_DOT: Record<NovaLiveEventVariant, string> = {
  order: "var(--v12-accent-primary)",
  payment: "var(--v12-accent-primary)",
  visit: "var(--v12-accent-secondary)",
  stock: "var(--v12-accent-secondary)",
  review: "var(--v12-accent-tertiary)",
  warning: "var(--v12-accent-warning)",
};

interface LiveEventsFeedProps {
  events: NovaLiveEvent[];
  query: string;
  paused: boolean;
  revealVersion: number;
  hoverNodeId: NovaLiveNodeId | null;
  lockedNodeId: NovaLiveNodeId | null;
  onHoverNode: (nodeId: NovaLiveNodeId | null) => void;
  onLockNode: (nodeId: NovaLiveNodeId) => void;
  onFeedHoverChange: (hovered: boolean) => void;
}

/**
 * LiveEventsFeed — sepuluh aktivitas terbaru dari wilayah layanan.
 * Baris baru selalu di atas, tinggi panel tidak berubah, dan hover dua arah
 * menyorot spoke/node radar yang sama.
 */
export function LiveEventsFeed({
  events,
  query,
  paused,
  revealVersion,
  hoverNodeId,
  lockedNodeId,
  onHoverNode,
  onLockNode,
  onFeedHoverChange,
}: LiveEventsFeedProps) {
  const navigate = useNavigate();
  const normalizedQuery = query.trim().toLowerCase();
  const isEmpty = events.length === 0;

  const handleListEnter = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.pointerType === "touch") return;
    onFeedHoverChange(true);
  };

  const handleListLeave = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.pointerType === "touch") return;
    onFeedHoverChange(false);
  };

  return (
    <article
      className={cn(
        "v12-glass-card v12-carte v12-card-3d p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden",
        isEmpty ? "v12-card-compact" : "flex-1 min-h-[430px] sm:min-h-[520px]",
      )}
      aria-label="Aktivitas langsung ELPIJI-X"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "h-2 w-2 shrink-0 rounded-full",
              paused || events.length === 0 ? "bg-[var(--v12-text-muted)]" : "bg-[var(--v12-accent-primary)]",
            )}
            aria-hidden="true"
          />
          <span className="truncate text-[13px] font-semibold text-[var(--v12-text-muted)]">
            Aktivitas Langsung
          </span>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--v12-surface-track)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--v12-text-secondary)]">
          {events.length > 0 ? `${events.length} terbaru` : "Belum ada aktivitas"}
        </span>
      </div>

      <div
        key={revealVersion}
        className="mt-3 flex min-h-0 flex-1 flex-col justify-between divide-y divide-[var(--v12-border-subtle)]"
        onPointerEnter={handleListEnter}
        onPointerLeave={handleListLeave}
      >
        {isEmpty ? (
          <V12EmptyCompact
            icon={Activity}
            title="Belum ada aktivitas live"
            description="Transaksi dan pesanan baru akan tampil di sini setelah tercatat di sistem."
            action={{
              label: "Catat transaksi",
              onClick: () => navigate("/app/transactions?action=new&type=income"),
            }}
          />
        ) : null}
        {events.map((event, index) => {
          const isSearchHit =
            normalizedQuery.length > 0 &&
            [event.title, event.district, event.time, NOVA_LIVE_VARIANT_LABEL[event.variant]]
              .join(" ")
              .toLowerCase()
              .includes(normalizedQuery);
          const isNodeHot = hoverNodeId === event.nodeId;
          const isNodeLocked = lockedNodeId === event.nodeId;
          return (
            <button
              key={event.id}
              type="button"
              data-v12-feed-node={event.nodeId}
              data-v12-feed-id={event.id}
              className={cn(
                "v12-live-feed-row translate-x-0 v12-live-feed-cascade",
                isNodeHot && "is-node-hot",
                isNodeLocked && "is-node-locked",
                isSearchHit && "is-search-hit",
                event.fresh && "is-fresh",
              )}
              style={{ "--feed-delay": `${180 + index * 45}ms` } as CSSProperties}
              aria-pressed={isNodeLocked}
              aria-label={`${event.title}, ${event.district}, ${event.time}`}
              onPointerEnter={(pointerEvent) => {
                if (pointerEvent.pointerType === "touch") return;
                onHoverNode(event.nodeId);
              }}
              onPointerLeave={(pointerEvent) => {
                if (pointerEvent.pointerType === "touch") return;
                onHoverNode(null);
              }}
              onFocus={() => onHoverNode(event.nodeId)}
              onBlur={() => onHoverNode(null)}
              onClick={() => onLockNode(event.nodeId)}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: VARIANT_DOT[event.variant] }}
                aria-hidden="true"
              />
              <span className="text-[13px] font-medium text-[var(--v12-text-primary)] truncate min-w-0 flex-1">
                {event.title}
              </span>
              <span className="text-[11px] font-medium text-[var(--v12-text-muted)] v12-tabular whitespace-nowrap shrink-0">
                {event.time}
              </span>
            </button>
          );
        })}
      </div>
    </article>
  );
}
