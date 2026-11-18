// Browse / SDO filter UI config, generated from the form definition: one
// filter per question flagged `filter`, grouped by form section. Both pages
// share it so the two filter panels can't drift apart.

import { FORM, PRIMARY_FILTER_IDS, type Option, type Question } from "@/lib/formDefinition";
import type { FilterKey } from "@/lib/queryFilters";

export type FilterDef = { key: FilterKey; label: string; terms: Option[] };

function termsFor(q: Question): Option[] {
  if (q.type === "benefit-matrix") return q.benefits ?? [];
  if (q.type === "roadmap-grid") {
    // One term per (area, timeframe) — "a. Fundamental … — Near-term"
    return (q.rows ?? []).flatMap((row) =>
      (q.columns ?? [])
        .filter((c) => c.key !== "na")
        .map((c) => ({ key: `${row.key}:${c.key}`, label: `${row.label.replace(/^[a-z]\.\s*/, "")} — ${c.label}` }))
    );
  }
  if (q.type === "yes-no") return [{ key: "yes", label: "Yes" }, { key: "no", label: "No" }];
  return q.options ?? [];
}

function defFor(q: Question): FilterDef {
  return { key: q.id, label: q.label, terms: termsFor(q) };
}

const ALL_FILTER_QUESTIONS = FORM.flatMap((s) => s.questions.filter((q) => q.flags?.filter));

// Always-visible row (order matters).
export const PRIMARY_FILTERS: FilterDef[] = PRIMARY_FILTER_IDS.map((id) => defFor(ALL_FILTER_QUESTIONS.find((q) => q.id === id)!));

// Everything else, grouped by section, behind "More filters".
export const MORE_FILTER_GROUPS: { title: string; filters: FilterDef[] }[] = FORM.map((s) => ({
  title: s.title,
  filters: s.questions.filter((q) => q.flags?.filter && !PRIMARY_FILTER_IDS.includes(q.id)).map(defFor),
})).filter((g) => g.filters.length > 0);

export const ALL_FILTER_DEFS: FilterDef[] = [...PRIMARY_FILTERS, ...MORE_FILTER_GROUPS.flatMap((g) => g.filters)];

export type Filters = Partial<Record<FilterKey, string[]>>;

export function filterCount(filters: Filters): number {
  return Object.values(filters).reduce((sum: number, v) => sum + (v?.length ?? 0), 0);
}

/** "Quality Control, LLM +2 more" — for report titles and scope labels. */
export function describeFilters(filters: Filters, defs: FilterDef[] = ALL_FILTER_DEFS, max = 3): string {
  const labels: string[] = [];
  for (const def of defs) {
    const values = filters[def.key];
    if (!values) continue;
    for (const v of values) labels.push(def.terms.find((t) => t.key === v)?.label ?? v);
  }
  if (labels.length === 0) return "";
  if (labels.length <= max) return labels.join(", ");
  return `${labels.slice(0, max).join(", ")} +${labels.length - max} more`;
}
