// Shared multi-select filter contract for use cases.
//
// Both GET /api/use-cases (URLSearchParams, repeated keys) and POST
// /api/search (JSON body, arrays) build a Prisma `where` clause from the
// same set of dimensions — every question flagged `filter` in
// src/lib/formDefinition.ts. Within one dimension, multiple selected values
// are OR'd (match ANY); across dimensions, filters AND together. Matching
// runs against the UseCaseFacet table, so it is indexed regardless of how
// many questions the form has.

import { FILTER_QUESTIONS } from "@/lib/formDefinition";

export type FilterKey = string;
export const ALL_FILTER_KEYS: FilterKey[] = FILTER_QUESTIONS.map((q) => q.id);
const KEY_SET = new Set(ALL_FILTER_KEYS);

export type FilterState = Partial<Record<FilterKey, string[]>>;

/** `?subDomain=qualityControl&subDomain=ehs` → { subDomain: [...] } */
export function readFiltersFromSearchParams(params: URLSearchParams): FilterState {
  const result: FilterState = {};
  for (const key of ALL_FILTER_KEYS) {
    const values = params.getAll(key).filter(Boolean);
    if (values.length > 0) result[key] = values;
  }
  return result;
}

/** JSON body with one string array per dimension. */
export function readFiltersFromBody(body: unknown): FilterState {
  const result: FilterState = {};
  if (!body || typeof body !== "object") return result;
  const record = body as Record<string, unknown>;
  for (const key of ALL_FILTER_KEYS) {
    const value = record[key];
    if (Array.isArray(value) && value.length > 0) {
      result[key] = value.filter((v): v is string => typeof v === "string" && v.length > 0);
    }
  }
  return result;
}

/** The filter part of a Prisma `where`. Callers AND this with a visibility
 *  clause (src/lib/useCaseWorkflow.ts). */
export function buildUseCaseWhere(filters: FilterState): { AND: Record<string, unknown>[] } {
  const AND: Record<string, unknown>[] = [];
  for (const [key, values] of Object.entries(filters)) {
    if (!KEY_SET.has(key) || !values || values.length === 0) continue;
    AND.push({ facets: { some: { fieldId: key, value: { in: values } } } });
  }
  return { AND };
}
