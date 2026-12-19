/** Status sorotan kartu/baris terhadap kata kunci pencarian topbar. */
export type AnalyticsSearchState = "hit" | "dim" | null;

export function searchStateClass(state: AnalyticsSearchState): string {
  if (state === "hit") return "v12-search-hit";
  if (state === "dim") return "v12-search-dim";
  return "";
}

/** Jeda dasar chart setelah portal mulai / initial mount (detik). */
export const V12_ANALYTICS_DELAY = 0.28;

/** Apakah baris breakdown cocok dengan salah satu token pencarian topbar. */
export function rowMatchesSearch(label: string, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return false;
  const normalized = label.toLowerCase();
  return tokens.some((token) => token.length >= 2 && normalized.includes(token));
}
