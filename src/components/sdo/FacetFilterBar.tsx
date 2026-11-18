"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { PRIMARY_FILTERS, filterCount, type Filters } from "@/lib/filterConfig";
import MultiSelectDropdown from "@/components/MultiSelectDropdown";

// URL-backed facet filters for the SDO analytics pages: every count on the
// page is recomputed for the selected sector / function / AI type / maturity
// / ISA-95 level, and the same query string opens the matching use cases in
// Browse & Search.
export default function FacetFilterBar({ total, unfiltered }: { total: number; unfiltered?: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const filters: Filters = {};
  for (const f of PRIMARY_FILTERS) {
    const v = params.getAll(f.key);
    if (v.length) filters[f.key] = v;
  }
  const active = filterCount(filters);

  function update(key: string, values: string[]) {
    const next = new URLSearchParams(params.toString());
    next.delete(key);
    for (const v of values) next.append(key, v);
    router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false });
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <div className="grid gap-2 sm:grid-cols-5">
        {PRIMARY_FILTERS.map((f) => (
          <MultiSelectDropdown key={f.key} label={f.label} terms={f.terms} value={filters[f.key] ?? []} onChange={(v) => update(f.key, v)} />
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>
          Scope: {total} published use case{total === 1 ? "" : "s"}
          {unfiltered !== undefined && unfiltered !== total ? ` of ${unfiltered}` : ""}
          {active > 0 ? ` · ${active} filter${active === 1 ? "" : "s"} applied` : " · all"}
        </span>
        {active > 0 && (
          <button type="button" onClick={() => router.replace(pathname, { scroll: false })} className="font-medium text-blue-600 hover:underline dark:text-blue-400">
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
