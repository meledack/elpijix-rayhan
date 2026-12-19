import { create } from "zustand";
import { chatApi } from "@/lib/api";
import { extractErrorMessage, getApiBaseUrl, getAuthToken } from "@/lib/client";
import { queryClient } from "@/lib/queryClient";
import type { ChatExecutedAction, ChatMessage, EmotionState, SSEEvent } from "@/lib/types";

const SESSION_KEY = "elpg-rayhan-lisa-session";

function makeSessionId(): string {
  const existing = (() => {
    try {
      return localStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  })();
  if (existing) return existing;
  const id = `lisa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    localStorage.setItem(SESSION_KEY, id);
  } catch {
    /* noop */
  }
  return id;
}

function parseEventBlock(block: string): SSEEvent | null {
  const lines = block.split(/\r?\n/);
  let event = "message";
  const dataLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trimStart());
    }
  }
  if (!dataLines.length) return null;
  const raw = dataLines.join("\n");
  try {
    return { event, data: JSON.parse(raw) as Record<string, unknown> };
  } catch {
    return { event, data: { raw } };
  }
}

interface ChatState {
  sessionId: string;
  messages: ChatMessage[];
  suggestions: string[];
  streaming: boolean;
  statusLabel: string;
  emotion: EmotionState;
  error: string | null;
  loadingHistory: boolean;
  abortController: AbortController | null;
  loadHistory: () => Promise<void>;
  loadSuggestions: () => Promise<void>;
  send: (message: string) => Promise<void>;
  stop: () => void;
  reset: () => Promise<void>;
  setEmotion: (emotion: EmotionState) => void;
  appendLocalAssistant: (message: string) => void;
}

let localCounter = 0;

function tempId(prefix: string): string {
  localCounter += 1;
  return `${prefix}-${Date.now()}-${localCounter}`;
}

function invalidateFinancialQueries(): void {
  void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  void queryClient.invalidateQueries({ queryKey: ["transactions"] });
  void queryClient.invalidateQueries({ queryKey: ["budgets"] });
  void queryClient.invalidateQueries({ queryKey: ["goals"] });
  void queryClient.invalidateQueries({ queryKey: ["recurring"] });
  void queryClient.invalidateQueries({ queryKey: ["ml"] });
  void queryClient.invalidateQueries({ queryKey: ["reports"] });
}

export const useChatStore = create<ChatState>((set, get) => ({
  sessionId: makeSessionId(),
  messages: [],
  suggestions: [],
  streaming: false,
  statusLabel: "",
  emotion: "neutral",
  error: null,
  loadingHistory: false,
  abortController: null,

  loadHistory: async () => {
    set({ loadingHistory: true, error: null });
    try {
      const data = await chatApi.history({ session_id: get().sessionId, page: 1, page_size: 100 });
      const messages: ChatMessage[] = data.messages.map((message) => ({
        ...message,
        actions: (() => {
          if (!message.action_payload) return undefined;
          try {
            const parsed = JSON.parse(message.action_payload) as ChatExecutedAction[];
            return Array.isArray(parsed) ? parsed : undefined;
          } catch {
            return undefined;
          }
        })(),
      }));
      set({ messages, loadingHistory: false });
      const lastAssistant = [...messages].reverse().find((message) => message.role === "assistant");
      if (lastAssistant) set({ emotion: lastAssistant.emotion_state });
    } catch (error) {
      set({ loadingHistory: false, error: extractErrorMessage(error) });
    }
  },

  loadSuggestions: async () => {
    try {
      const data = await chatApi.suggestions();
      set({ suggestions: data.suggestions });
    } catch {
      set({
        suggestions: [
          "Analisis pengeluaran terbesarku bulan ini",
          "Prediksi saldo akhir bulan dengan Machine Learning",
          "Catat beli kopi 28rb pakai QRIS",
          "Cek anomali transaksi terbaru",
        ],
      });
    }
  },

  send: async (rawMessage) => {
    const message = rawMessage.trim();
    if (!message || get().streaming) return;
    const sessionId = get().sessionId;
    const userMessage: ChatMessage = {
      id: tempId("user"),
      session_id: sessionId,
      role: "user",
      content: message,
      intent_type: "chat",
      action_payload: null,
      emotion_state: "neutral",
      created_at: new Date().toISOString(),
    };
    const assistantId = tempId("assistant");
    const assistantMessage: ChatMessage = {
      id: assistantId,
      session_id: sessionId,
      role: "assistant",
      content: "",
      intent_type: "chat",
      action_payload: null,
      emotion_state: "thinking",
      created_at: new Date().toISOString(),
      pending: true,
      actions: [],
      suggestions: [],
    };
    const controller = new AbortController();
    set((state) => ({
      messages: [...state.messages, userMessage, assistantMessage],
      streaming: true,
      statusLabel: "Menghubungkan ke LISA...",
      emotion: "thinking",
      error: null,
      abortController: controller,
    }));

    const token = getAuthToken();
    const base = getApiBaseUrl();
    let executedTools = 0;

    const patchAssistant = (patch: Partial<ChatMessage>) => {
      set((state) => ({
        messages: state.messages.map((entry) =>
          entry.id === assistantId ? { ...entry, ...patch } : entry,
        ),
      }));
    };

    try {
      const response = await fetch(`${base}/api/ai/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ message, session_id: sessionId }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const detail = await response.text();
        let parsed = detail;
        try {
          const json = JSON.parse(detail) as { detail?: string };
          parsed = json.detail ?? detail;
        } catch {
          /* keep raw */
        }
        throw new Error(parsed || `Stream gagal (${response.status})`);
      }
      if (!response.body) throw new Error("Browser tidak mendukung streaming response.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";
      let donePayload: Record<string, unknown> | null = null;

      const handleEvent = (event: SSEEvent) => {
        const data = event.data;
        switch (event.event) {
          case "status": {
            const label = typeof data.label === "string" ? data.label : "";
            if (label) set({ statusLabel: label });
            const nextEmotion = data.emotion_state;
            if (
              nextEmotion === "neutral" ||
              nextEmotion === "happy" ||
              nextEmotion === "thinking" ||
              nextEmotion === "alert" ||
              nextEmotion === "sarcastic"
            ) {
              patchAssistant({ emotion_state: nextEmotion });
              set({ emotion: nextEmotion });
            }
            break;
          }
          case "tool_result": {
            executedTools += 1;
            const action = data as unknown as ChatExecutedAction;
            set((state) => ({
              messages: state.messages.map((entry) =>
                entry.id === assistantId
                  ? { ...entry, actions: [...(entry.actions ?? []), action] }
                  : entry,
              ),
            }));
            break;
          }
          case "token": {
            const text = typeof data.text === "string" ? data.text : "";
            if (text) {
              accumulated += text;
              patchAssistant({ content: accumulated, pending: true });
            }
            break;
          }
          case "done": {
            donePayload = data;
            break;
          }
          case "error": {
            throw new Error(typeof data.detail === "string" ? data.detail : "LISA mengalami gangguan.");
          }
          default:
            break;
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          const block = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const parsed = parseEventBlock(block);
          if (parsed) handleEvent(parsed);
          boundary = buffer.indexOf("\n\n");
        }
      }
      if (buffer.trim()) {
        const parsed = parseEventBlock(buffer);
        if (parsed) handleEvent(parsed);
      }

      if (!donePayload) {
        throw new Error("Stream berakhir tanpa event done.");
      }
      const doneData = donePayload as Record<string, unknown>;
      const reply = typeof doneData.reply === "string" ? doneData.reply : accumulated;
      const emotion = (doneData.emotion_state as EmotionState) ?? "neutral";
      const suggestions = Array.isArray(doneData.suggested_followups)
        ? (doneData.suggested_followups as string[])
        : [];
      const actions = Array.isArray(doneData.executed_actions)
        ? (doneData.executed_actions as ChatExecutedAction[])
        : [];
      patchAssistant({
        id: typeof doneData.message_id === "number" ? doneData.message_id : assistantId,
        content: reply,
        intent_type: typeof doneData.intent_type === "string" ? doneData.intent_type : "general_chat",
        emotion_state: emotion,
        pending: false,
        actions,
        suggestions,
        created_at:
          typeof doneData.created_at === "string" ? doneData.created_at : new Date().toISOString(),
      });
      set({
        streaming: false,
        statusLabel: "",
        emotion,
        suggestions: suggestions.length ? suggestions : get().suggestions,
        abortController: null,
      });
      const userRowId = typeof doneData.user_message_id === "number" ? doneData.user_message_id : userMessage.id;
      set((state) => ({
        messages: state.messages.map((entry) =>
          entry.id === userMessage.id ? { ...entry, id: userRowId } : entry,
        ),
      }));
      if (executedTools > 0 || actions.length > 0) {
        invalidateFinancialQueries();
      }
    } catch (error) {
      if (controller.signal.aborted) {
        patchAssistant({
          content: "Dihentikan. LISA kembali ke mode siaga.",
          pending: false,
          emotion_state: "neutral",
        });
        set({ streaming: false, statusLabel: "", abortController: null });
        return;
      }
      const messageText = extractErrorMessage(error instanceof Error ? new Error(error.message) : error);
      patchAssistant({
        content: `⚠️ ${messageText}`,
        pending: false,
        emotion_state: "alert",
      });
      set({
        streaming: false,
        statusLabel: "",
        error: messageText,
        emotion: "alert",
        abortController: null,
      });
    }
  },

  stop: () => {
    get().abortController?.abort();
  },

  reset: async () => {
    const sessionId = get().sessionId;
    try {
      await chatApi.reset(sessionId);
    } catch {
      /* reset locally anyway */
    }
    set({
      messages: [],
      streaming: false,
      statusLabel: "",
      emotion: "neutral",
      error: null,
      suggestions: [],
    });
    await get().loadSuggestions();
  },

  setEmotion: (emotion) => set({ emotion }),

  appendLocalAssistant: (message) => {
    set((state) => ({
      messages: [
        ...state.messages,
        {
          id: tempId("assistant"),
          session_id: state.sessionId,
          role: "assistant",
          content: message,
          intent_type: "general_chat",
          action_payload: null,
          emotion_state: "neutral",
          created_at: new Date().toISOString(),
        },
      ],
    }));
  },
}));
