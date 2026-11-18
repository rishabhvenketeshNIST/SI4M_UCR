"use client";

import { useCallback, useEffect, useState } from "react";
import { PRIMARY_FILTERS, MORE_FILTER_GROUPS, filterCount, type Filters } from "@/lib/filterConfig";
import type { FilterKey } from "@/lib/queryFilters";
import MultiSelectDropdown from "@/components/MultiSelectDropdown";
import UseCaseCard from "@/components/UseCaseCard";
import type { SerializedUseCase } from "@/lib/serialize";

const emptyFilters: Filters = {};

// Filters can be pre-applied from the URL (SDO drill-down links), e.g.
// /browse?subDomain=qualityInspection&standardsUsed=opcUa.
export default function BrowseClient({ initialFilters = emptyFilters }: { initialFilters?: Filters }) {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [showMore, setShowMore] = useState(() => Object.keys(initialFilters).some((k) => !PRIMARY_FILTERS.some((f) => f.key === k)));
  const [results, setResults] = useState<(SerializedUseCase & { score?: number })[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"browse" | "search">("browse");

  const runStructuredQuery = useCallback(async (f: Filters) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      for (const [key, values] of Object.entries(f)) {
        for (const v of values ?? []) params.append(key, v);
      }
      const res = await fetch(`/api/use-cases?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Query failed");
      setResults(data.useCases);
      setMode("browse");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Query failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load everything on first visit.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    runStructuredQuery(initialFilters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) {
      runStructuredQuery(filters);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: query, ...filters }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Search failed");
      setResults(data.results);
      setMode("search");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
    } finally {
      setLoading(false);
    }
  }

  function updateFilter(key: FilterKey, values: string[]) {
    const next = { ...filters, [key]: values.length > 0 ? values : undefined };
    setFilters(next);
    if (mode === "browse" && !query.trim()) runStructuredQuery(next);
  }

  function clearAll() {
    setQuery("");
    setFilters(emptyFilters);
    runStructuredQuery(emptyFilters);
  }

  const activeCount = filterCount(filters);
  const primaryActiveCount = PRIMARY_FILTERS.reduce((n, f) => n + (filters[f.key]?.length ?? 0), 0);
  const moreActiveCount = activeCount - primaryActiveCount;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Browse & search use cases</h1>
      <p className="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">
        Describe your problem to find similar use cases by meaning, or build
        a structured query across any field from the submission form — each
        filter matches any of the values you select within it, and filters
        combine with each other and with free-text search.
      </p>

      <form onSubmit={handleSearch} className="mt-6 flex gap-2">
        <input
          className="block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900"
          placeholder='Describe your problem, e.g. "we need to catch defective welds before final assembly"'
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="submit"
          className="shrink-0 rounded-md bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Search
        </button>
      </form>

      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        {PRIMARY_FILTERS.map((f) => (
          <MultiSelectDropdown
            key={f.key}
            label={f.label}
            terms={f.terms}
            value={filters[f.key] ?? []}
            onChange={(v) => updateFilter(f.key, v)}
          />
        ))}
      </div>

      <div className="mt-3">
        <button
          type="button"
          onClick={() => setShowMore((s) => !s)}
          className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
        >
          {showMore ? "Hide more filters" : "More filters"}
          {!showMore && moreActiveCount > 0 ? ` (${moreActiveCount} active)` : ""}
        </button>
      </div>

      {showMore && (
        <div className="mt-3 space-y-4 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          {MORE_FILTER_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {group.title}
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                {group.filters.map((f) => (
                  <MultiSelectDropdown
                    key={f.key}
                    label={f.label}
                    terms={f.terms}
                    value={filters[f.key] ?? []}
                    onChange={(v) => updateFilter(f.key, v)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {loading ? "Loading…" : `${results.length} result${results.length === 1 ? "" : "s"}`}
          {mode === "search" && !loading && " · ranked by semantic similarity"}
          {activeCount > 0 && ` · ${activeCount} filter${activeCount === 1 ? "" : "s"} applied`}
        </p>
        <button onClick={clearAll} className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400">
          Clear all
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="mt-6 grid gap-4">
        {results.map((uc) => (
          <UseCaseCard key={uc.id} useCase={uc} score={uc.score} />
        ))}
        {!loading && results.length === 0 && !error && (
          <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No use cases match. Try broadening your filters.
          </p>
        )}
      </div>
    </div>
  );
}
