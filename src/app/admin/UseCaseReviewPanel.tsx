"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { ReviewItem } from "@/app/api/admin/reviews/route";

export default function UseCaseReviewPanel() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/reviews");
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Couldn't load the review queue.");
      setItems(data.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load the review queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  if (loading) return <p className="text-sm text-slate-500 dark:text-slate-400">Loading…</p>;
  if (error) return <p className="text-sm text-red-600 dark:text-red-400">{error}</p>;
  if (items.length === 0) return <p className="text-sm text-slate-500 dark:text-slate-400">Nothing is waiting for review.</p>;

  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li
          key={`${item.kind}-${item.id}`}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  item.kind === "submission"
                    ? "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                    : "bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300"
                }`}
              >
                {item.kind === "submission" ? "New use case" : `Changes to published${typeof item.changedFields === "number" ? ` · ${item.changedFields} field${item.changedFields === 1 ? "" : "s"}` : ""}`}
              </span>
              <span className="font-medium text-slate-900 dark:text-white">{item.title || "Untitled"}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {item.submitterName || "Unknown submitter"}
              {item.submitterOrg ? ` · ${item.submitterOrg}` : ""}
              {item.submittedAt ? ` · submitted ${new Date(item.submittedAt).toLocaleString()}` : ""}
            </p>
          </div>
          <Link
            href={`/admin/reviews/${item.kind}/${item.id}`}
            className="shrink-0 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Review
          </Link>
        </li>
      ))}
    </ul>
  );
}
