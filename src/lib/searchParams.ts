import { readFiltersFromSearchParams, type FilterState } from "@/lib/queryFilters";

export type RawSearchParams = Record<string, string | string[] | undefined>;

/** Next.js page `searchParams` → URLSearchParams (repeated keys preserved). */
export function toUrlSearchParams(raw: RawSearchParams): URLSearchParams {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined) continue;
    for (const x of Array.isArray(v) ? v : [v]) p.append(k, x);
  }
  return p;
}

export function filtersFromPageParams(raw: RawSearchParams): FilterState {
  return readFiltersFromSearchParams(toUrlSearchParams(raw));
}
