import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { prefersReducedMotion } from "../../hooks/useV12Transition";
import { useV12Dashboard } from "../../hooks/useV12Dashboard";
import { api } from "../../lib/api";
import type { V12PageProps } from "../../pages/v12/pageProps";
import type { OrderPage, TransactionPage } from "../../types";
import { LiveEventsFeed } from "../components/live/LiveEventsFeed";
import { LiveGeoMap } from "../components/live/LiveGeoMap";
import { LiveNetworkMap } from "../components/live/LiveNetworkMap";
import {
  buildNovaLive,
  createNovaLiveEvent,
  type NovaLiveEvent,
  type NovaLiveNode,
  type NovaLiveNodeId,
} from "../v12Data";

interface LivePulse {
  nodeId: NovaLiveNodeId;
  token: number;
}

const LIVE_DELTAS = [2, 1, 3, -1, 2, 1, 3, 2, -2, 1] as const;

/**
 * LivePage — Pantauan Live NOVA V12.
 * Key `revealVersion` me-remount isi halaman agar animasi replay bersih.
 * Simulator hanya berjalan bila ada node wilayah dan event live nyata.
 */
export function LivePage(props: V12PageProps) {
  return <LivePageInner key={props.revealVersion} {...props} />;
}

/**
 * Split 8:4: radar hub-and-spoke + feed sepuluh aktivitas. Simulator berjalan
 * tiap 2,8–3,6 detik, berhenti saat tab tersembunyi, feed di-hover, tombol
 * Jeda, atau prefers-reduced-motion; event baru memicu paket dari node ke hub.
 */
function LivePageInner({ search, revealVersion }: V12PageProps) {
  const dashboard = useV12Dashboard();
  const transactionsQuery = useQuery<TransactionPage>({
    queryKey: ["live-transactions"],
    queryFn: async () => {
      const response = await api.get<TransactionPage>("/api/transactions", { params: { page_size: 10 } });
      return response.data;
    },
    staleTime: 30_000,
    retry: 0,
  });
  const ordersQuery = useQuery<OrderPage>({
    queryKey: ["live-orders"],
    queryFn: async () => {
      const response = await api.get<OrderPage>("/api/orders", { params: { page_size: 10 } });
      return response.data;
    },
    staleTime: 30_000,
    retry: 0,
  });

  const live = useMemo(
    () => buildNovaLive(dashboard.data, transactionsQuery.data, ordersQuery.data),
    [dashboard.data, transactionsQuery.data, ordersQuery.data],
  );
  const namesRef = useRef<string[]>(live.names);
  namesRef.current = live.names;

  const [nodes, setNodes] = useState<NovaLiveNode[]>(() => live.nodes.map((node) => ({ ...node })));
  const [events, setEvents] = useState<NovaLiveEvent[]>(() => live.events.map((event) => ({ ...event })));
  const [liveCount, setLiveCount] = useState(live.activeCount);
  const [manualPaused, setManualPaused] = useState(false);
  const [feedHovered, setFeedHovered] = useState(false);
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  const [motionReduced, setMotionReduced] = useState(prefersReducedMotion);
  const [hoverNodeId, setHoverNodeId] = useState<NovaLiveNodeId | null>(null);
  const [lockedNodeId, setLockedNodeId] = useState<NovaLiveNodeId | null>(null);
  const [pulse, setPulse] = useState<LivePulse | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (): void => setMotionReduced(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onVisibilityChange = (): void => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibilityChange);
    onVisibilityChange();
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  useEffect(() => {
    seqRef.current = 0;
    setNodes(live.nodes.map((node) => ({ ...node })));
    setEvents(live.events.map((event) => ({ ...event })));
    setLiveCount(live.activeCount);
    setPulse(null);
    setHoverNodeId(null);
    setLockedNodeId(null);
  }, [live]);

  const hasLiveActivity = nodes.length > 0 && events.length > 0;
  const running =
    hasLiveActivity && live.live && !manualPaused && !feedHovered && !hidden && !motionReduced;
  const paused = !running;

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      seqRef.current += 1;
      const seq = seqRef.current;
      const event = createNovaLiveEvent(seq, namesRef.current);
      const delta = LIVE_DELTAS[(seq - 1) % LIVE_DELTAS.length] ?? 1;

      setLiveCount((current) => Math.max(0, current + delta));
      setNodes((current) =>
        current.map((node) =>
          node.id === event.nodeId
            ? { ...node, orders: Math.max(0, node.orders + delta), lastEvent: "baru saja" }
            : node,
        ),
      );
      setEvents((current) => [
        { ...event },
        ...current.map((item) => (item.fresh ? { ...item, fresh: false } : item)),
      ].slice(0, 10));
      setPulse({ nodeId: event.nodeId, token: Date.now() + seq });
    }, 2800 + Math.random() * 800);

    return () => window.clearInterval(interval);
  }, [running]);

  const handleTogglePause = useCallback((next: boolean): void => setManualPaused(next), []);
  const handleHoverNode = useCallback((nodeId: NovaLiveNodeId | null): void => setHoverNodeId(nodeId), []);
  const handleLockNode = useCallback((nodeId: NovaLiveNodeId): void => {
    setLockedNodeId((current) => (current === nodeId ? null : nodeId));
  }, []);
  const handleFeedHoverChange = useCallback((hovered: boolean): void => setFeedHovered(hovered), []);

  return (
    <section
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full items-stretch pb-8"
      aria-label="Halaman Pantauan Live"
    >
      <div className="lg:col-span-8 flex flex-col min-w-0">
        <LiveNetworkMap
          nodes={nodes}
          liveCount={liveCount}
          revealVersion={revealVersion}
          paused={paused}
          onTogglePause={handleTogglePause}
          hoverNodeId={hoverNodeId}
          lockedNodeId={lockedNodeId}
          onHoverNode={handleHoverNode}
          onLockNode={handleLockNode}
          pulse={pulse}
          query={search}
          motionReduced={motionReduced}
        />
      </div>

      <div className="lg:col-span-4 flex flex-col min-w-0">
        <LiveEventsFeed
          events={events}
          query={search}
          paused={paused}
          revealVersion={revealVersion}
          hoverNodeId={hoverNodeId}
          lockedNodeId={lockedNodeId}
          onHoverNode={handleHoverNode}
          onLockNode={handleLockNode}
          onFeedHoverChange={handleFeedHoverChange}
        />
      </div>

      <LiveGeoMap
        nodes={nodes}
        paused={paused}
        hoverNodeId={hoverNodeId}
        lockedNodeId={lockedNodeId}
        onHoverNode={handleHoverNode}
        onLockNode={handleLockNode}
        query={search}
        motionReduced={motionReduced}
      />
    </section>
  );
}
