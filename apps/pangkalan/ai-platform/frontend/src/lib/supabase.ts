import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { budgetApi, dashboardApi, goalApi, noteApi, paymentApi, recurringApi, transactionApi } from "@/lib/api";
import type { CloudSnapshot, Transaction } from "@/lib/types";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();

export const SUPABASE_TABLE = "elpg_snapshots";

let client: SupabaseClient | null = null;

export function supabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function supabaseProjectUrl(): string {
  return SUPABASE_URL;
}

export function getSupabase(): SupabaseClient | null {
  if (!supabaseConfigured()) return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

export function ownerKey(userId: number): string {
  return `elpg-user-${userId}`;
}

async function fetchAllTransactions(): Promise<Transaction[]> {
  const collected: Transaction[] = [];
  let page = 1;
  for (let index = 0; index < 25; index += 1) {
    const response = await transactionApi.list({ page, page_size: 200, sort: "newest" });
    collected.push(...response.items);
    if (collected.length >= response.total_count || response.items.length === 0) break;
    page += 1;
  }
  return collected;
}

export async function buildCloudSnapshot(user: { id: number; name: string }) {
  const [dashboard, goals, budgets, recurring, notes, payments, transactions] =
    await Promise.all([
      dashboardApi.overview(30),
      goalApi.list(),
      budgetApi.list(),
      recurringApi.list(),
      noteApi.list(),
      paymentApi.list(),
      fetchAllTransactions(),
    ]);
  return {
    schema_version: 1,
    app: "E-LPG Rayhan AI",
    generated_at: new Date().toISOString(),
    user: { id: user.id, name: user.name },
    dashboard,
    goals,
    budgets,
    recurring,
    notes,
    payments,
    transactions,
  };
}

export async function pushCloudSnapshot(
  userId: number,
  payload: Record<string, unknown>,
): Promise<CloudSnapshot> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase belum dikonfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY.");
  const { data, error } = await supabase
    .from(SUPABASE_TABLE)
    .insert({ owner_key: ownerKey(userId), payload, version: 1 })
    .select("id, created_at, payload, version")
    .single();
  if (error) throw new Error(error.message);
  return data as CloudSnapshot;
}

export async function listCloudSnapshots(
  userId: number,
  limit = 6,
): Promise<CloudSnapshot[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from(SUPABASE_TABLE)
    .select("id, created_at, payload, version")
    .eq("owner_key", ownerKey(userId))
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as CloudSnapshot[];
}

export async function deleteCloudSnapshot(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase.from(SUPABASE_TABLE).delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export function snapshotSize(snapshot: CloudSnapshot): number {
  try {
    return new Blob([JSON.stringify(snapshot.payload)]).size;
  } catch {
    return 0;
  }
}
