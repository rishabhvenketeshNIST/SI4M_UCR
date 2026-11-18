"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { SerializedUseCase } from "@/lib/serialize";
import type { WorkflowSummary } from "@/lib/useCaseWorkflow";
import { WorkflowBadge } from "@/components/WorkflowBanner";

type Row = SerializedUseCase & { workflow: WorkflowSummary };

const GROUPS: { title: string; match: (w: WorkflowSummary) => boolean }[] = [
  { title: "Needs your attention", match: (w) => w.tone === "red" },
  { title: "Drafts", match: (w) => w.status === "draft" && w.tone !== "red" },
  { title: "Waiting for approval", match: (w) => w.tone === "amber" },
  { title: "Published", match: (w) => w.status === "published" && w.tone !== "amber" && w.tone !== "red" },
];

export default function MyUseCasesList() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/use-cases?scope=mine");
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Couldn't load your use cases.");
      setRows(data.useCases ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load your use cases.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function act(id: string, label: string, path: string, method: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(`${id}:${label}`);
    setError(null);
    try {
      const res = await fetch(path, { method });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "That didn't work.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <p className="text-sm text-slate-500 dark:text-slate-400">Loading…</p>;

  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="text-slate-600 dark:text-slate-300">You haven&rsquo;t started a use case yet.</p>
        <Link href="/submit" className="mt-3 inline-block text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400">
          Submit your first use case →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {error && (
        <div className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">{error}</div>
      )}
      {GROUPS.map((group) => {
        const items = rows.filter((r) => group.match(r.workflow));
        if (items.length === 0) return null;
        return (
          <section key={group.title}>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {group.title} ({items.length})
            </h2>
            <ul className="mt-3 space-y-2">
              {items.map((uc) => {
                const w = uc.workflow;
                const unpublished = w.status !== "published";
                return (
                  <li key={uc.id} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/use-cases/${uc.id}`} className="font-medium text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400">
                            {uc.title || "Untitled draft"}
                          </Link>
                          <WorkflowBadge workflow={w} />
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Last edited {new Date(uc.updatedAt).toLocaleString()}
                          {uc.publishedAt && ` · published ${new Date(uc.publishedAt).toLocaleDateString()}`}
                        </p>
                        {w.note && (
                          <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
                            <span className="font-semibold">Reviewer&rsquo;s note:</span> {w.note}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        <Link
                          href={`/use-cases/${uc.id}/edit`}
                          className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          {w.canSubmit && w.status === "draft" ? "Edit & submit" : "Edit"}
                        </Link>
                        {w.canWithdraw && (
                          <button
                            onClick={() => act(uc.id, "withdraw", `/api/use-cases/${uc.id}/withdraw`, "POST")}
                            disabled={!!busy}
                            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            {busy === `${uc.id}:withdraw` ? "Withdrawing…" : "Withdraw"}
                          </button>
                        )}
                        {w.status === "published" && (w.revisionStatus === "draft" || w.revisionStatus === "pending") && (
                          <button
                            onClick={() =>
                              act(uc.id, "discard", `/api/use-cases/${uc.id}/revision`, "DELETE", "Discard your unapproved changes? The published version stays as it is.")
                            }
                            disabled={!!busy}
                            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            {busy === `${uc.id}:discard` ? "Discarding…" : "Discard changes"}
                          </button>
                        )}
                        {unpublished && (
                          <button
                            onClick={() => act(uc.id, "delete", `/api/use-cases/${uc.id}`, "DELETE", `Delete "${uc.title || "this draft"}"? This can't be undone.`)}
                            disabled={!!busy}
                            className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950"
                          >
                            {busy === `${uc.id}:delete` ? "Deleting…" : "Delete"}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
