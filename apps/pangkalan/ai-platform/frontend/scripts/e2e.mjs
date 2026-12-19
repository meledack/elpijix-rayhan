#!/usr/bin/env node
/**
 * E-LPG Rayhan — end-to-end API contract suite.
 *
 * Usage:
 *   node scripts/e2e.mjs
 *   E2E_API_BASE=http://127.0.0.1:8100 node scripts/e2e.mjs
 *
 * The suite exercises auth, dashboard, transaction/budget/goal/recurring CRUD,
 * the four ML pillars, LISA sync chat, SSE streaming order, reports, audit,
 * pangkalan overview, payment simulation and notes CRUD. CRUD fixtures are
 * deleted before exit; simulated payments stay in the ledger on purpose.
 */
const API_BASE = (process.env.E2E_API_BASE ?? "http://127.0.0.1:8100").replace(/\/+$/, "");
const DEMO_EMAIL = process.env.E2E_EMAIL ?? "demo@elpgrayhan.test";
const DEMO_PASSWORD = process.env.E2E_PASSWORD ?? "demo12345";
const TIMEOUT_MS = Number(process.env.E2E_TIMEOUT_MS ?? 120_000);

let token = "";
let passed = 0;
let failed = 0;
const failures = [];
const cleanup = [];

const colors = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  yellow: "\x1b[33m",
};

function log(message) {
  console.log(message);
}

function ok(name) {
  passed += 1;
  log(`  ${colors.green}✓${colors.reset} ${name}`);
}

function fail(name, error) {
  failed += 1;
  const message = error instanceof Error ? error.message : String(error);
  failures.push({ name, message });
  log(`  ${colors.red}✗${colors.reset} ${name}\n      ${colors.dim}${message}${colors.reset}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(path, { method = "GET", body, headers = {}, expect = [200], raw = false } = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!expect.includes(response.status)) {
    throw new Error(`${method} ${path} → ${response.status}: ${typeof data === "string" ? data : JSON.stringify(data)?.slice(0, 400)}`);
  }
  return raw ? { response, data } : data;
}

async function step(name, fn) {
  try {
    await fn();
    ok(name);
  } catch (error) {
    fail(name, error);
  }
}

function parseSseBlock(block) {
  const lines = block.split(/\r?\n/);
  let event = "message";
  const dataLines = [];
  for (const line of lines) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
  }
  if (!dataLines.length) return null;
  const raw = dataLines.join("\n");
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = { raw };
  }
  return { event, data };
}

async function streamChat(message, sessionId) {
  const response = await fetch(`${API_BASE}/api/ai/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message, session_id: sessionId }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok || !response.body) {
    throw new Error(`SSE gagal (${response.status}): ${await response.text()}`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const events = [];
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const parsed = parseSseBlock(block);
      if (parsed) events.push(parsed);
      boundary = buffer.indexOf("\n\n");
    }
  }
  if (buffer.trim()) {
    const parsed = parseSseBlock(buffer);
    if (parsed) events.push(parsed);
  }
  return events;
}

async function main() {
  log(`\n${colors.cyan}E-LPG Rayhan E2E suite${colors.reset}`);
  log(`${colors.dim}API ${API_BASE}${colors.reset}\n`);

  await step("health endpoint reports ok", async () => {
    const health = await request("/api/health");
    assert(health.status === "ok" || health.status === "healthy", `status=${health.status}`);
  });

  await step("demo login returns JWT + user", async () => {
    const auth = await request("/api/auth/demo-login", { method: "POST" });
    assert(typeof auth.access_token === "string" && auth.access_token.length > 20, "missing access_token");
    assert(auth.user?.email === DEMO_EMAIL, `unexpected user ${auth.user?.email}`);
    token = auth.access_token;
  });

  if (!token) {
    log(`\n${colors.red}Cannot continue without auth token.${colors.reset}`);
    process.exit(1);
  }

  await step("auth/me matches demo profile", async () => {
    const me = await request("/api/auth/me");
    assert(me.email === DEMO_EMAIL, "email mismatch");
    assert(typeof me.monthly_expense_limit === "number", "missing limits");
  });

  await step("dashboard returns KPIs, charts, persona", async () => {
    const dashboard = await request("/api/dashboard?days=30");
    assert(typeof dashboard.kpis?.total_balance === "number", "missing kpis");
    assert(Array.isArray(dashboard.monthly_cashflow), "missing cashflow");
    assert(Array.isArray(dashboard.categories), "missing categories");
    assert(dashboard.persona && typeof dashboard.persona.persona === "string", "missing persona");
  });

  let transactionId = null;
  await step("transaction create → update → list → delete", async () => {
    const created = await request("/api/transactions", {
      method: "POST",
      body: {
        title: `E2E kopi ${Date.now()}`,
        amount: 12_345,
        type: "expense",
        category: "Makanan & Minuman",
        payment_method: "QRIS",
        notes: "e2e fixture",
        transaction_date: new Date().toISOString(),
      },
      expect: [200, 201],
    });
    transactionId = created.id;
    assert(created.title.includes("E2E kopi"), "title mismatch");
    cleanup.push(async () => {
      if (transactionId) await request(`/api/transactions/${transactionId}`, { method: "DELETE", expect: [200, 204, 404] });
    });

    const updated = await request(`/api/transactions/${transactionId}`, {
      method: "PUT",
      body: { amount: 22_000, notes: "e2e updated" },
    });
    assert(updated.amount === 22_000, "update failed");

    const list = await request("/api/transactions?page=1&page_size=5&type=expense&sort=amount_desc");
    assert(list.items.length > 0, "empty transaction list");
    assert(typeof list.total_count === "number", "missing total_count");
  });

  await step("transaction CSV export streams attachment", async () => {
    const response = await fetch(`${API_BASE}/api/transactions/export?type=expense`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    assert(response.status === 200, `status ${response.status}`);
    const contentType = response.headers.get("content-type") ?? "";
    assert(contentType.includes("text/csv"), `content-type ${contentType}`);
    const text = await response.text();
    assert(text.split("\n").length > 1, "csv has no data rows");
  });

  let budgetId = null;
  await step("budget create → update → delete", async () => {
    const budgets = await request("/api/budgets");
    const categories = [
      "Makanan & Minuman",
      "Transportasi",
      "Belanja",
      "Tagihan & Utilitas",
      "Hiburan",
      "Kesehatan",
      "Pendidikan",
      "Cicilan & Utang",
      "Donasi",
      "Lainnya",
    ];
    const free = categories.find((category) => !budgets.some((budget) => budget.category === category)) ?? "Lainnya";
    const created = await request("/api/budgets", {
      method: "POST",
      body: { category: free, monthly_limit: 750_000, alert_threshold_pct: 75 },
      expect: [200, 201],
    });
    budgetId = created.id;
    cleanup.push(async () => {
      if (budgetId) await request(`/api/budgets/${budgetId}`, { method: "DELETE", expect: [200, 204, 404] });
    });
    const updated = await request(`/api/budgets/${budgetId}`, { method: "PATCH", body: { monthly_limit: 900_000 } });
    assert(updated.monthly_limit === 900_000, "budget update failed");
  });

  let goalId = null;
  await step("goal create → deposit → withdraw → delete", async () => {
    const created = await request("/api/goals", {
      method: "POST",
      body: {
        title: `E2E Target ${Date.now()}`,
        target_amount: 5_000_000,
        current_amount: 500_000,
        deadline: new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10),
        accent_color: "#00F5D4",
        icon: "🎯",
      },
      expect: [200, 201],
    });
    goalId = created.id;
    cleanup.push(async () => {
      if (goalId) await request(`/api/goals/${goalId}`, { method: "DELETE", expect: [200, 204, 404] });
    });
    const deposited = await request(`/api/goals/${goalId}/mutate`, {
      method: "POST",
      body: { action: "deposit", amount: 250_000, notes: "e2e deposit" },
    });
    assert(deposited.current_amount >= 750_000, "deposit failed");
    const withdrawn = await request(`/api/goals/${goalId}/mutate`, {
      method: "POST",
      body: { action: "withdraw", amount: 100_000, notes: "e2e withdraw" },
    });
    assert(withdrawn.current_amount < deposited.current_amount, "withdraw failed");
  });

  let recurringId = null;
  await step("recurring create → toggle → delete", async () => {
    const created = await request("/api/recurring", {
      method: "POST",
      body: {
        title: `E2E Langganan ${Date.now()}`,
        amount: 49_000,
        type: "expense",
        category: "Hiburan",
        payment_method: "GoPay",
        frequency: "monthly",
        next_run_date: new Date(Date.now() + 5 * 86_400_000).toISOString(),
        is_active: true,
        notes: "e2e fixture",
      },
      expect: [200, 201],
    });
    recurringId = created.id;
    cleanup.push(async () => {
      if (recurringId) await request(`/api/recurring/${recurringId}`, { method: "DELETE", expect: [200, 204, 404] });
    });
    const updated = await request(`/api/recurring/${recurringId}`, { method: "PATCH", body: { is_active: false } });
    assert(updated.is_active === false, "toggle failed");
  });

  await step("ML insights exposes four pillars + forecast", async () => {
    const insights = await request("/api/ml/insights");
    assert(typeof insights.metrics?.expense?.r2 === "number", "missing R²");
    assert(Array.isArray(insights.feature_importance) && insights.feature_importance.length > 0, "missing features");
    assert(Array.isArray(insights.forecast) && insights.forecast.length >= 7, "missing forecast");
    assert(insights.persona && typeof insights.persona.persona === "string", "missing persona");
    assert(typeof insights.model_version === "number", "missing model version");
  });

  await step("ML category prediction returns ranked candidates", async () => {
    const prediction = await request("/api/ml/predict-category", {
      method: "POST",
      body: { title: "Beli kopi susu di kafe", type: "expense" },
    });
    assert(typeof prediction.category === "string" && prediction.category.length > 0, "missing category");
    assert(prediction.top_3_candidates.length >= 1, "missing candidates");
  });

  await step("ML what-if simulation returns trajectory + goals", async () => {
    const simulation = await request("/api/ml/simulate", {
      method: "POST",
      body: { expense_reduction_pct: 20, additional_monthly_income: 500_000, simulation_months: 12 },
    });
    assert(Array.isArray(simulation.simulated?.trajectory) && simulation.simulated.trajectory.length >= 6, "missing trajectory");
    assert(Array.isArray(simulation.goals), "missing goal acceleration");
    assert(typeof simulation.summary === "string" && simulation.summary.length > 10, "missing summary");
  });

  await step("ML anomalies list + rescan", async () => {
    const anomalies = await request("/api/ml/anomalies");
    assert(Array.isArray(anomalies.items), "items not array");
    assert(anomalies.total >= 1, "no seeded anomalies detected");
    const rescanned = await request("/api/ml/anomalies/rescan", { method: "POST" });
    assert(typeof rescanned.updated === "number", "missing updated");
  });

  await step("LISA sync chat returns reply + intent", async () => {
    const response = await request("/api/ai/chat", {
      method: "POST",
      body: { message: "Berapa total pengeluaran bulan ini?", session_id: "e2e-sync" },
    });
    assert(typeof response.reply === "string" && response.reply.length > 10, "missing reply");
    assert(typeof response.intent_type === "string", "missing intent");
    assert(Array.isArray(response.executed_actions), "missing actions");
    assert(typeof response.message_id === "number", "missing message id");
  });

  await step("LISA input mode inserts multi-item Indonesian rows", async () => {
    const response = await request("/api/ai/chat", {
      method: "POST",
      body: {
        message: "Catat zztest kopi 21rb dan zztest gaji freelance 333rb",
        session_id: "e2e-lisa-input",
      },
    });
    assert(response.intent_type === "crud_create", `intent ${response.intent_type}`);
    assert(response.executed_actions.length >= 1, "no LISA actions");
    const list = await request("/api/transactions?search=zztest&page_size=20");
    assert(list.total_count >= 2, `expected 2 rows, got ${list.total_count}`);
    const types = new Set(list.items.map((item) => item.type));
    assert(types.has("expense") && types.has("income"), `types ${[...types].join(",")}`);
    assert(list.items.every((item) => item.source === "ai_chat"), "source not ai_chat");
    for (const item of list.items) {
      await request(`/api/transactions/${item.id}`, { method: "DELETE", expect: [200, 204, 404] });
    }
  });

  await step("LISA output mode answers live balance + forecast", async () => {
    const forecast = await request("/api/ai/chat", {
      method: "POST",
      body: { message: "Prediksi pengeluaran 30 hari ke depan", session_id: "e2e-lisa-output" },
    });
    assert(forecast.intent_type === "ml_forecast", `intent ${forecast.intent_type}`);
    assert(forecast.reply.length > 10, "forecast reply too short");
    assert(forecast.executed_actions.length >= 1, "forecast executed no tool");
    const balance = await request("/api/ai/chat", {
      method: "POST",
      body: { message: "Berapa saldo saya sekarang?", session_id: "e2e-lisa-output" },
    });
    assert(balance.reply.length > 10, "balance reply too short");
    assert(/saldo|balance|rp/i.test(balance.reply), "balance reply missing amount");
  });

  await step("LISA SSE emits status → tool_result → token → done", async () => {
    const events = await streamChat("Analisis pengeluaran terbesarku bulan ini", "e2e-stream");
    const names = events.map((event) => event.event);
    assert(names[0] === "status", `first event ${names[0]}`);
    assert(names.includes("token"), "no token event");
    assert(names.includes("done"), "no done event");
    assert(names[names.length - 1] === "done", `last event ${names[names.length - 1]}`);
    assert(names.includes("tool_result"), `no tool_result (${names.join(", ")})`);
    const done = events.find((event) => event.event === "done");
    assert(typeof done.data.reply === "string" && done.data.reply.length > 10, "done missing reply");
    assert(done.data.emotion_state, "done missing emotion");
  });

  await step("chat history + suggestions + reset", async () => {
    const history = await request("/api/ai/chat/history?session_id=e2e-stream&page=1&page_size=50");
    assert(Array.isArray(history.messages) && history.messages.length >= 2, "history empty");
    const suggestions = await request("/api/ai/chat/suggestions");
    assert(Array.isArray(suggestions.suggestions) && suggestions.suggestions.length > 0, "no suggestions");
    const reset = await request("/api/ai/chat/history?session_id=e2e-stream", { method: "DELETE" });
    assert(typeof reset.deleted === "number", "reset failed");
  });

  await step("reports monthly + trends + heatmap", async () => {
    const now = new Date();
    const monthly = await request(`/api/reports/monthly?year=${now.getFullYear()}&month=${now.getMonth() + 1}`);
    assert(monthly.period && typeof monthly.period.label === "string", "missing period");
    assert(Array.isArray(monthly.categories), "missing categories");
    assert(Array.isArray(monthly.daily) && monthly.daily.length >= 28, "missing daily series");
    const trends = await request("/api/reports/trends?months=6");
    assert(Array.isArray(trends.labels) && trends.labels.length === 6, "trend labels");
    const heatmap = await request("/api/reports/heatmap?days=120");
    assert(Array.isArray(heatmap.cells) && heatmap.cells.length >= 100, "heatmap cells");
  });

  await step("JSON statement + audit trail", async () => {
    const statement = await request("/api/reports/statement");
    assert(statement.app === "E-LPG Rayhan AI", "brand mismatch");
    assert(Array.isArray(statement.transactions), "statement transactions");
    const audit = await request("/api/reports/audit?page=1&page_size=12");
    assert(Array.isArray(audit.items), "audit items");
    assert(audit.total > 0, "audit empty");
    assert(Array.isArray(audit.action_counts), "audit action counts");
  });

  await step("pangkalan overview returns depot, resellers, routes", async () => {
    const overview = await request("/api/pangkalan/overview");
    assert(overview.depot.name.includes("E-LPG Rayhan"), "depot brand mismatch");
    assert(overview.depot.latitude === -2.9967129, "depot latitude");
    assert(overview.depot.longitude === 104.7389599, "depot longitude");
    assert(Array.isArray(overview.resellers) && overview.resellers.length >= 7, "resellers");
    assert(Array.isArray(overview.routes) && overview.routes.length >= 4, "routes");
    assert(overview.totals.resellers === overview.resellers.length, "totals mismatch");
    assert(overview.stock["3kg"] === overview.resellers.reduce((sum, item) => sum + item.stock_3kg, 0), "stock 3kg");
    const ids = new Set(overview.resellers.map((item) => item.id));
    for (const route of overview.routes) {
      assert(route.reseller_ids.every((id) => ids.has(id)), `route ${route.id} references unknown reseller`);
    }
    assert(overview.resellers.every((item) => item.distance_km >= 0), "distance");
  });

  await step("payment checkout → simulate → paid ledger", async () => {
    const methods = await request("/api/payments/methods");
    assert(Array.isArray(methods.items) && methods.items.length === 2, "payment methods");
    assert(typeof methods.demo_mode === "boolean", "demo_mode flag");

    const checkout = await request("/api/payments/checkout", {
      method: "POST",
      expect: [201],
      body: { gateway: "xendit", amount: 125_000, description: "E2E top up Xendit" },
    });
    assert(checkout.payment.status === "pending", "checkout must be pending");
    assert(checkout.payment.reference.startsWith("ELPG-XENDIT-"), "reference prefix");
    assert(typeof checkout.instructions === "string" && checkout.instructions.length > 10, "instructions");

    if (checkout.simulated) {
      const paid = await request(`/api/payments/${checkout.payment.id}/simulate`, { method: "POST" });
      assert(paid.status === "paid" && paid.paid_at, "simulation did not credit");
      const summary = await request("/api/payments/summary");
      assert(summary.total_paid >= 125_000, "summary total_paid");
      const ledger = await request("/api/transactions?source=payment&page_size=50");
      assert(ledger.items.some((row) => row.amount === 125_000 && row.source === "payment"), "payment ledger row");
    } else {
      assert(checkout.checkout_url, "live checkout must expose invoice url");
      await request(`/api/payments/${checkout.payment.id}/cancel`, { method: "POST" });
    }
  });

  await step("notes create → pin → autosave update → delete", async () => {
    const title = `E2E Catatan ${Date.now()}`;
    const created = await request("/api/notes", {
      method: "POST",
      expect: [201],
      body: {
        title,
        content_html: "<h2>Restock</h2><p>Kirim 40 tabung 3 kg.</p>",
        content_json: { type: "doc", content: [{ type: "paragraph" }] },
        tags: "e2e, pangkalan",
        is_pinned: false,
      },
    });
    assert(created.title === title, "note title");
    assert(created.content_json?.type === "doc", "content json roundtrip");

    const updated = await request(`/api/notes/${created.id}`, {
      method: "PATCH",
      body: { title: `${title} v2`, is_pinned: true, content_html: "<p>Autosaved.</p>" },
    });
    assert(updated.is_pinned === true, "note pin");
    assert(updated.content_html.includes("Autosaved"), "note autosave");

    const listed = await request("/api/notes");
    assert(Array.isArray(listed) && listed.length > 0, "notes list");
    assert(listed[0].id === created.id, "pinned note must sort first");

    const deleted = await request(`/api/notes/${created.id}`, { method: "DELETE" });
    assert(deleted.deleted === 1, "note delete");
  });

  await step("unauthorized access is rejected", async () => {
    const response = await fetch(`${API_BASE}/api/dashboard`, { signal: AbortSignal.timeout(30_000) });
    assert(response.status === 401 || response.status === 403, `expected 401/403, got ${response.status}`);
  });

  log("\nCleaning up E2E fixtures...");
  for (const task of cleanup.reverse()) {
    try {
      await task();
    } catch (error) {
      log(`  ${colors.dim}cleanup warning: ${error instanceof Error ? error.message : error}${colors.reset}`);
    }
  }

  log(`\n${colors.cyan}Result${colors.reset}: ${colors.green}${passed} passed${colors.reset}, ${failed ? colors.red : colors.dim}${failed} failed${colors.reset}`);
  if (failures.length) {
    for (const failure of failures) log(`  ${colors.red}•${colors.reset} ${failure.name}: ${failure.message}`);
    process.exit(1);
  }
  log(`${colors.green}All end-to-end checks passed.${colors.reset}\n`);
}

main().catch((error) => {
  console.error(`\n${colors.red}Fatal E2E error:${colors.reset}`, error);
  process.exit(1);
});
