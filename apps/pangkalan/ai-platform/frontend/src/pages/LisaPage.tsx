import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowUp,
  Bot,
  BrainCircuit,
  CircleStop,
  Cpu,
  Eraser,
  Gauge,
  Keyboard,
  Radio,
  RotateCcw,
  ScanEye,
  ShieldAlert,
  Sparkles,
  Terminal,
  User,
  Waves,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { ParticleMorphEngine } from "@/components/lisa/ParticleMorphEngine";
import { EMOTION_LINES, LISA_PROMPTS, SHAPE_NAMES, type ShapeId } from "@/lib/constants";
import { cn, formatDateTime, relativeTime } from "@/lib/format";
import { sfx } from "@/lib/audio";
import { useChatStore } from "@/stores/chatStore";
import { useAuthStore } from "@/stores/authStore";
import type { ChatExecutedAction, ChatMessage, EmotionState } from "@/lib/types";

const EMOTION_META: Record<EmotionState, { label: string; tone: string; ring: string; glow: string }> = {
  neutral: { label: "Calm", tone: "text-teal", ring: "#00F5D4", glow: "rgba(0,245,212,0.24)" },
  happy: { label: "Delighted", tone: "text-emerald", ring: "#10B981", glow: "rgba(16,185,129,0.26)" },
  thinking: { label: "Processing", tone: "text-violet-300", ring: "#8B5CF6", glow: "rgba(139,92,246,0.26)" },
  alert: { label: "Alert", tone: "text-crimson", ring: "#FF3B6B", glow: "rgba(255,59,107,0.28)" },
  sarcastic: { label: "Sarcastic", tone: "text-amber", ring: "#F59E0B", glow: "rgba(245,158,11,0.24)" },
};

const INTENT_LABELS: Record<string, string> = {
  general_chat: "general chat",
  analytics_query: "analytics",
  add_transaction: "transaction tool",
  create_budget: "budget tool",
  deposit_goal: "goal tool",
  create_goal: "goal tool",
  forecast_query: "forecast",
  anomaly_query: "anomaly scan",
  what_if: "simulation",
  report_query: "report",
};

function renderInline(text: string, keyPrefix: string) {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**")) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${index}`} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>,
      );
    } else {
      nodes.push(
        <code key={`${keyPrefix}-c-${index}`} className="rounded bg-white/8 px-1 py-0.5 font-mono text-[0.92em] text-teal">
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = match.index + token.length;
    index += 1;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function RichText({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={index} className="h-1" />;
        const bullet = /^[-•*]\s+/.test(trimmed);
        const numbered = /^\d+[.)]\s+/.test(trimmed);
        const heading = /^#{1,3}\s+/.test(trimmed);
        const text = heading ? trimmed.replace(/^#{1,3}\s+/, "") : bullet ? trimmed.replace(/^[-•*]\s+/, "") : trimmed;
        if (bullet || numbered) {
          return (
            <div key={index} className="flex gap-2">
              <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-teal/70" />
              <span className="min-w-0 flex-1">{renderInline(text, `l-${index}`)}</span>
            </div>
          );
        }
        if (heading) {
          return (
            <p key={index} className="pt-1 font-display text-[12px] font-semibold uppercase tracking-[0.08em] text-teal/90">
              {renderInline(text, `h-${index}`)}
            </p>
          );
        }
        return <p key={index}>{renderInline(trimmed, `p-${index}`)}</p>;
      })}
    </div>
  );
}

function ActionChip({ action }: { action: ChatExecutedAction }) {
  const ok = action.status === "ok";
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-lg border px-2.5 py-1.5",
        ok ? "border-teal/20 bg-teal/[0.06]" : "border-crimson/25 bg-crimson/[0.06]",
      )}
    >
      <span className={cn("mt-0.5", ok ? "text-teal" : "text-crimson")}>
        {ok ? <Zap className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
      </span>
      <div className="min-w-0">
        <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-slate-500">{action.tool}</p>
        <p className={cn("truncate text-[10px]", ok ? "text-slate-300" : "text-crimson")}>{action.summary}</p>
      </div>
    </div>
  );
}

function MessageBubble({ message, streaming }: { message: ChatMessage; streaming: boolean }) {
  const isUser = message.role === "user";
  const meta = EMOTION_META[message.emotion_state] ?? EMOTION_META.neutral;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn("flex gap-2.5", isUser && "flex-row-reverse")}
    >
      <div
        className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
          isUser ? "border-white/10 bg-white/[0.04] text-slate-400" : "border-teal/25 bg-teal/[0.08] text-teal",
        )}
      >
        {isUser ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
      </div>
      <div className={cn("min-w-0 max-w-[86%]", isUser && "flex flex-col items-end")}>
        <div className="mb-1 flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.14em] text-slate-600">
          <span className={isUser ? "" : meta.tone}>{isUser ? "you" : "lisa"}</span>
          <span>{formatDateTime(message.created_at)}</span>
          {!isUser && message.intent_type && message.intent_type !== "chat" ? (
            <span className="text-slate-500">{INTENT_LABELS[message.intent_type] ?? message.intent_type}</span>
          ) : null}
        </div>
        <div
          className={cn(
            "rounded-2xl border px-3.5 py-2.5 text-[12px] leading-relaxed",
            isUser
              ? "rounded-tr-sm border-teal/20 bg-teal/[0.09] text-slate-100"
              : "rounded-tl-sm border-white/8 bg-white/[0.025] text-slate-300",
          )}
        >
          {message.pending && !message.content ? (
            <span className="flex items-center gap-1 py-1">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal/70"
                  style={{ animationDelay: `${dot * 160}ms` }}
                />
              ))}
            </span>
          ) : (
            <RichText content={message.content} />
          )}
          {message.pending && message.content && streaming ? (
            <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-teal/80 align-middle" />
          ) : null}
        </div>
        {!isUser && message.actions && message.actions.length > 0 ? (
          <div className="mt-1.5 flex w-full flex-wrap gap-1.5">
            {message.actions.map((action, index) => (
              <div key={`${action.tool}-${index}`} className="min-w-[140px] flex-1 sm:max-w-[220px]">
                <ActionChip action={action} />
              </div>
            ))}
          </div>
        ) : null}
        {!isUser && !message.pending && message.suggestions && message.suggestions.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {message.suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => {
                  void useChatStore.getState().send(suggestion);
                  sfx.play("click");
                }}
                className="chip text-left text-[10px] transition-colors hover:border-teal/40 hover:text-teal"
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </motion.div>
  );
}

export function LisaPage() {
  const messages = useChatStore((state) => state.messages);
  const streamEmotion = useChatStore((state) => state.emotion);
  const streaming = useChatStore((state) => state.streaming);
  const statusLabel = useChatStore((state) => state.statusLabel);
  const suggestions = useChatStore((state) => state.suggestions);
  const loadingHistory = useChatStore((state) => state.loadingHistory);
  const loadHistory = useChatStore((state) => state.loadHistory);
  const loadSuggestions = useChatStore((state) => state.loadSuggestions);
  const send = useChatStore((state) => state.send);
  const stop = useChatStore((state) => state.stop);
  const reset = useChatStore((state) => state.reset);
  const user = useAuthStore((state) => state.user);

  const [input, setInput] = useState("");
  const [shape, setShape] = useState<ShapeId>("sage");
  const [emotionLock, setEmotionLock] = useState<EmotionState | null>(null);
  const [showShapeRail, setShowShapeRail] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const shapeIndex = useMemo(() => SHAPE_NAMES.findIndex((item) => item.id === shape), [shape]);
  const emotion = emotionLock ?? streamEmotion;
  const emotionMeta = EMOTION_META[emotion];
  const quote = useMemo(() => {
    const lines = EMOTION_LINES[emotion] ?? EMOTION_LINES.neutral;
    return lines[Math.floor(Math.random() * lines.length)];
  }, [emotion]);

  const cycleShape = useCallback((direction: 1 | -1) => {
    setShape((current) => {
      const index = SHAPE_NAMES.findIndex((item) => item.id === current);
      const next = (index + direction + SHAPE_NAMES.length) % SHAPE_NAMES.length;
      return SHAPE_NAMES[next].id;
    });
    sfx.play("morph");
  }, []);

  useEffect(() => {
    void loadHistory();
    void loadSuggestions();
  }, [loadHistory, loadSuggestions]);

  useEffect(() => {
    const onNext = () => cycleShape(1);
    const onPrev = () => cycleShape(-1);
    window.addEventListener("lisa:shape-next", onNext);
    window.addEventListener("lisa:shape-prev", onPrev);
    return () => {
      window.removeEventListener("lisa:shape-next", onNext);
      window.removeEventListener("lisa:shape-prev", onPrev);
    };
  }, [cycleShape]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [messages, streaming, statusLabel]);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const submit = () => {
    const text = input.trim();
    if (!text || streaming) return;
    setInput("");
    sfx.play("whoosh");
    void send(text);
  };

  const handleReset = async () => {
    await reset();
    sfx.play("toggle");
  };

  const latestAssistant = [...messages].reverse().find((message) => message.role === "assistant" && !message.pending);
  const toolCount = messages.reduce((total, message) => total + (message.actions?.length ?? 0), 0);

  return (
    <div className="space-y-4 pb-2">
      <section className="relative overflow-hidden rounded-2xl border border-white/8 bg-gradient-to-r from-teal/[0.06] via-violet/[0.045] to-transparent p-4 sm:p-5">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-teal/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="relative flex h-1.5 w-1.5">
                <span className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-60", streaming ? "bg-violet" : "bg-emerald")} />
                <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", streaming ? "bg-violet" : "bg-emerald")} />
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-teal/80">
                L.I.S.A · {streaming ? "streaming" : "online"}
              </span>
              <Badge tone="violet">two-way</Badge>
              {toolCount > 0 ? <Badge tone="teal">{toolCount} tool calls</Badge> : null}
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Halooo {user?.name?.split(" ")[0] ?? "Rayhan"}.
              <span className="ml-2 hidden text-slate-500 sm:inline">Mau ngapain hari ini?</span>
            </h2>
            <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-400">
              LISA membaca ledger, menjalankan tool finansial, dan memindahkan partikel emosinya sesuai konteks.{" "}
              <span className="text-slate-500">Coba tanya soal saldo, anomali, atau target tabungan.</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<ScanEye className="h-3.5 w-3.5" />}
              onClick={() => setShowShapeRail((value) => !value)}
            >
              Morph shape
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={<Eraser className="h-3.5 w-3.5" />}
              onClick={() => void handleReset()}
              disabled={streaming}
            >
              Reset sesi
            </Button>
          </div>
        </div>
      </section>

      <AnimatePresence initial={false}>
        {showShapeRail ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <Card className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-5 sm:p-4">
              {SHAPE_NAMES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setShape(item.id);
                    sfx.play("morph");
                  }}
                  className={cn(
                    "rounded-xl border px-2.5 py-2 text-left transition-colors",
                    shape === item.id
                      ? "border-teal/40 bg-teal/[0.08]"
                      : "border-white/8 bg-white/[0.015] hover:border-white/20",
                  )}
                >
                  <p className={cn("text-[11px] font-semibold", shape === item.id ? "text-teal" : "text-slate-300")}>{item.label}</p>
                  <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">{item.hint}</p>
                </button>
              ))}
            </Card>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card padded={false} className="relative flex h-[66vh] min-h-[480px] flex-col overflow-hidden xl:h-[calc(100vh-310px)]">
          <div className="flex items-center justify-between border-b border-white/8 bg-void/60 px-3 py-2.5 sm:px-4">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-teal/25 bg-teal/[0.08]">
                <Terminal className="h-3.5 w-3.5 text-teal" />
              </span>
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-slate-400">lisa@e-lpg ~ terminal</p>
                <p className="font-mono text-[8px] text-slate-600">
                  {messages.length} pesan · sesi {useChatStore.getState().sessionId.slice(-6)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  streaming ? "animate-pulse bg-violet" : "bg-emerald",
                )}
              />
              <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-slate-500">{streaming ? "busy" : "idle"}</span>
            </div>
          </div>

          <div ref={scrollRef} className="crt-scroll flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-4">
            {loadingHistory && messages.length === 0 ? (
              <div className="flex h-full items-center justify-center">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                  <RotateCcw className="h-3.5 w-3.5 animate-spin" /> memuat riwayat neural...
                </div>
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <div className="relative mb-5 h-16 w-16">
                  <div className="absolute inset-0 animate-[spinSlow_14s_linear_infinite] rounded-full border border-teal/25" />
                  <div className="absolute inset-2 animate-[spinSlow_10s_linear_infinite_reverse] rounded-full border border-violet/25" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Sparkles className="h-5 w-5 text-teal" />
                  </div>
                </div>
                <p className="font-display text-sm font-semibold text-slate-200">Belum ada percakapan.</p>
                <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-slate-500">
                  LISA bisa mencatat transaksi, membuat budget, deposit target, dan menjalankan forecast — langsung ke database.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                  {LISA_PROMPTS.slice(0, 3).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => {
                        void send(prompt);
                        sfx.play("click");
                      }}
                      className="chip text-left text-[10px] hover:border-teal/40 hover:text-teal"
                    >
                      {prompt.length > 48 ? `${prompt.slice(0, 48)}…` : prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => <MessageBubble key={message.id} message={message} streaming={streaming} />)
            )}

            <AnimatePresence>
              {streaming ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-2 rounded-lg border border-violet/15 bg-violet/[0.05] px-3 py-2"
                >
                  <BrainCircuit className="h-3.5 w-3.5 animate-pulse text-violet-300" />
                  <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-violet-200/80">
                    {statusLabel || "LISA sedang berpikir..."}
                  </span>
                  <span className="ml-auto flex gap-0.5">
                    {[0, 1, 2].map((dot) => (
                      <span
                        key={dot}
                        className="h-1 w-1 animate-pulse rounded-full bg-violet-300"
                        style={{ animationDelay: `${dot * 180}ms` }}
                      />
                    ))}
                  </span>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <div className="border-t border-white/8 bg-void/60 p-2.5 sm:p-3">
            {suggestions.length > 0 && !streaming ? (
              <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
                {suggestions.slice(0, 4).map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      void send(suggestion);
                      sfx.play("click");
                    }}
                    className="chip shrink-0 whitespace-nowrap text-[9px] hover:border-teal/40 hover:text-teal"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="flex items-end gap-2">
              <div className="relative flex-1">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      submit();
                    }
                  }}
                  rows={1}
                  placeholder="Tulis perintah... contoh: catat kopi 28rb QRIS"
                  className="input-base min-h-[42px] max-h-28 w-full resize-none py-2.5 pr-3 text-[12px] leading-relaxed"
                  disabled={streaming}
                />
              </div>
              {streaming ? (
                <Button
                  variant="danger"
                  size="icon"
                  className="h-[42px] w-[42px]"
                  onClick={() => {
                    stop();
                    sfx.play("toggle");
                  }}
                  aria-label="Stop stream"
                >
                  <CircleStop className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  size="icon"
                  className="h-[42px] w-[42px]"
                  onClick={submit}
                  disabled={!input.trim()}
                  aria-label="Kirim pesan"
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
              )}
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">
              <span className="flex items-center gap-1">
                <Keyboard className="h-2.5 w-2.5" /> enter kirim · shift+enter baris baru
              </span>
              <span className="hidden sm:block">SSE · token stream · tool calling</span>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card padded={false} className="relative overflow-hidden p-4">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-40 opacity-60" style={{ background: `radial-gradient(ellipse at 50% 0%, ${emotionMeta.glow}, transparent 70%)` }} />
            <div className="relative flex items-center justify-between">
              <div>
                <p className="label-eyebrow mb-1">Emotion field</p>
                <h3 className={cn("font-display text-sm font-semibold", emotionMeta.tone)}>{emotionMeta.label}</h3>
              </div>
              <Badge tone="slate">
                <Radio className="h-3 w-3" /> live
              </Badge>
            </div>

            <div className="relative mt-2 h-52 w-full overflow-hidden rounded-xl border border-white/5 bg-void/50">
              <ParticleMorphEngine
                shape={shape}
                emotion={emotion}
                onShapeChange={(next) => setShape(next)}
                className="absolute inset-0"
              />
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <button type="button" onClick={() => cycleShape(-1)} className="chip h-7 px-2 text-[9px] hover:text-teal" aria-label="Shape sebelumnya">
                ← prev
              </button>
              <div className="text-center">
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-teal">{SHAPE_NAMES[shapeIndex >= 0 ? shapeIndex : 0].label}</p>
                <p className="font-mono text-[8px] text-slate-600">
                  {shapeIndex + 1} / {SHAPE_NAMES.length} · {SHAPE_NAMES[shapeIndex >= 0 ? shapeIndex : 0].hint}
                </p>
              </div>
              <button type="button" onClick={() => cycleShape(1)} className="chip h-7 px-2 text-[9px] hover:text-teal" aria-label="Shape berikutnya">
                next →
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-1">
              {(Object.keys(EMOTION_META) as EmotionState[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    setEmotionLock(option);
                    sfx.play("click");
                  }}
                  className={cn(
                    "flex-1 rounded-lg border px-1.5 py-1.5 font-mono text-[8px] uppercase tracking-[0.1em] transition-colors",
                    emotion === option
                      ? "border-white/20 bg-white/8 text-slate-100"
                      : "border-transparent bg-white/[0.02] text-slate-500 hover:text-slate-300",
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
            {emotionLock ? (
              <button
                type="button"
                onClick={() => setEmotionLock(null)}
                className="mt-2 w-full rounded-lg border border-white/8 py-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-slate-500 hover:text-teal"
              >
                kembali ke emosi live
              </button>
            ) : null}

            <p className="mt-3 rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-2 text-[10px] leading-relaxed text-slate-400">
              “{quote}”
            </p>
          </Card>

          <Card padded={false} className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="label-eyebrow mb-1">Neural telemetry</p>
                <h3 className="text-sm font-semibold text-slate-100">Session vitals</h3>
              </div>
              <Activity className="h-4 w-4 text-teal" />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { label: "Pesan", value: String(messages.length), icon: Terminal, tone: "text-teal" },
                { label: "Tool calls", value: String(toolCount), icon: Zap, tone: "text-violet-300" },
                { label: "Intent", value: latestAssistant ? (INTENT_LABELS[latestAssistant.intent_type] ?? latestAssistant.intent_type) : "—", icon: BrainCircuit, tone: "text-teal-soft" },
                { label: "Terakhir", value: latestAssistant ? relativeTime(latestAssistant.created_at) : "—", icon: Cpu, tone: "text-slate-300" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-2">
                  <div className="flex items-center gap-1.5">
                    <stat.icon className={cn("h-3 w-3", stat.tone)} />
                    <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">{stat.label}</p>
                  </div>
                  <p className={cn("mt-1 truncate text-[11px] font-semibold", stat.tone)}>{stat.value}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <ProgressRing progress={Math.min(100, messages.length * 4)} size={38} stroke={4}>
                <Gauge className="h-3 w-3 text-teal" />
              </ProgressRing>
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate-500">context load</p>
                <p className="text-[10px] text-slate-400">
                  {messages.length > 0 ? "Konteks finansial tersinkron dengan tool result terakhir." : "Belum ada konteks sesi."}
                </p>
              </div>
            </div>
          </Card>

          <Card padded={false} className="p-4">
            <div className="flex items-center gap-2">
              <Waves className="h-4 w-4 text-teal" />
              <h3 className="text-sm font-semibold text-slate-100">Quick commands</h3>
            </div>
            <div className="mt-3 space-y-1.5">
              {LISA_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={streaming}
                  onClick={() => {
                    void send(prompt);
                    sfx.play("click");
                  }}
                  className="group flex w-full items-center gap-2 rounded-lg border border-white/5 bg-white/[0.015] px-2.5 py-2 text-left transition-colors hover:border-teal/25 hover:bg-teal/[0.03] disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-teal/70" />
                  <span className="line-clamp-2 text-[10px] leading-snug text-slate-400 group-hover:text-slate-200">{prompt}</span>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
