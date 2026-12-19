/** Status sorotan kartu terhadap kata kunci pencarian topbar. */
export type OverviewSearchState = "hit" | "dim" | null;

export function searchStateClass(state: OverviewSearchState): string {
  if (state === "hit") return "v12-search-hit";
  if (state === "dim") return "v12-search-dim";
  return "";
}
