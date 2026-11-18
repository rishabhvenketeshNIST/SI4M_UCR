"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState, PageHeader, Pill, Provenance, btnPrimary, btnSecondary } from "@/components/sdo/Widgets";
import DownloadLink from "@/components/sdo/DownloadLink";

export type GapRow = {
  id: string;
  title: string;
  category: string;
  categoryLabel: string;
  description: string;
  status: string;
  supportCount: number;
  categoryCount: number;
  sectors: number;
  aiTypes: number;
  safetyCritical: number;
  score: number;
  confidence: "low" | "medium" | "high";
  priorityOverride: number | null;
  decidedTimeframe: string | null;
  timeframes: { near: number; mid: number; long: number };
};

export const STATUS_TONE: Record<string, "slate" | "blue" | "green" | "amber" | "red" | "violet"> = {
  candidate: "amber",
  reviewed: "blue",
  approved: "green",
  merged: "slate",
  dismissed: "red",
};

export const STATUS_HELP: Record<string, string> = {
  candidate: "Produced by clustering; not yet looked at by a reviewer",
  reviewed: "A reviewer confirmed the wording and evidence",
  approved: "Accepted as a real standards gap for roadmap and contributions",
  merged: "Folded into another gap by a reviewer",
  dismissed: "Reviewer judged this is not a standards gap (or not supported by evidence)",
};

export default function GapRegisterClient({ rows, admin, lastRebuild }: { rows: GapRow[]; admin: boolean; lastRebuild: { at: string; detail: string | null } | null }) {
  const router = useRouter();
  const [status, setStatus] = useState<string>("active");
  const [category, setCategory] = useState<string>("");
  const [sort, setSort] = useState<"score" | "support" | "title">("score");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const categories = useMemo(() => [...new Map(rows.map((r) => [r.category, r.categoryLabel])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [rows]);
  const visible = useMemo(() => {
    let list = rows;
    if (status === "active") list = list.filter((r) => r.status !== "merged" && r.status !== "dismissed");
    else if (status !== "all") list = list.filter((r) => r.status === status);
    if (category) list = list.filter((r) => r.category === category);
    const eff = (r: GapRow) => r.priorityOverride ?? r.score;
    return [...list].sort((a, b) => (sort === "score" ? eff(b) - eff(a) || b.supportCount - a.supportCount : sort === "support" ? b.supportCount - a.supportCount || eff(b) - eff(a) : a.title.localeCompare(b.title)));
  }, [rows, status, category, sort]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);

  async function rebuild() {
    if (!confirm("Rebuild the gap register from all published use cases? Existing gaps are matched by key, so review decisions are kept; gaps whose evidence has vanished are removed unless reviewed.")) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/sdo/gaps", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Rebuild failed");
      const s = data.summary;
      setMsg(`Rebuilt: ${s.gaps} gaps from ${s.useCases} use cases (${s.created} new, ${s.matched} kept, ${s.removed} removed).`);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Rebuild failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="py-8">
      <PageHeader
        title="Standards gap register"
        actions={
          <>
            <DownloadLink href="/api/sdo/export/gaps?format=csv" className={btnSecondary}>
              Export CSV
            </DownloadLink>
            <DownloadLink href="/api/sdo/export/gaps?format=md" className={btnSecondary}>
              Export Markdown
            </DownloadLink>
            {admin && (
              <button type="button" onClick={rebuild} disabled={busy} className={btnPrimary}>
                {busy ? "Rebuilding…" : "Rebuild from use cases"}
              </button>
            )}
          </>
        }
      >
        Submitters&apos; free-text gap statements, grouped into consolidated gaps: within each gap category, statements whose embeddings are close (cosine ≥ 0.5 to the group&apos;s most central statement) form one gap. Grouping is deterministic and marked <Provenance kind="inferred" />; wording, status and priority decisions are made by reviewers and recorded in the audit log.
      </PageHeader>

      <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {lastRebuild ? `Last rebuilt ${new Date(lastRebuild.at).toLocaleString()}` : "Not built yet."}
        {msg && <span className="ml-2 font-medium text-slate-700 dark:text-slate-200">{msg}</span>}
      </div>

      {rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No gaps in the register">
            {admin ? "Use “Rebuild from use cases” to cluster the gap statements of all published use cases." : "An administrator has not built the gap register yet."}
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900">
                <option value="active">Active ({rows.filter((r) => r.status !== "merged" && r.status !== "dismissed").length})</option>
                {Object.keys(STATUS_HELP).map((s) => (
                  <option key={s} value={s}>
                    {s} ({counts[s] ?? 0})
                  </option>
                ))}
                <option value="all">All ({rows.length})</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900">
                <option value="">All categories</option>
                {categories.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900">
                <option value="score">Priority score</option>
                <option value="support">Supporting use cases</option>
                <option value="title">Title</option>
              </select>
            </label>
            <span className="ml-auto text-slate-500 dark:text-slate-400">
              {visible.length} gap{visible.length === 1 ? "" : "s"}
            </span>
          </div>

          <ul className="mt-4 grid gap-3">
            {visible.map((g) => (
              <li key={g.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/sdo/gaps/${g.id}`} className="text-base font-semibold text-slate-900 hover:text-blue-600 hover:underline dark:text-white dark:hover:text-blue-400">
                        {g.title}
                      </Link>
                      <Pill tone={STATUS_TONE[g.status] ?? "slate"} title={STATUS_HELP[g.status]}>
                        {g.status}
                      </Pill>
                      {g.decidedTimeframe && <Pill tone="violet">{g.decidedTimeframe}-term (decided)</Pill>}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{g.categoryLabel}</p>
                    <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{g.description}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white" title={g.priorityOverride != null ? `Manual override; computed score ${g.score}` : "Computed under default weights"}>
                      {g.priorityOverride ?? g.score}
                      {g.priorityOverride != null && <span className="ml-1 align-top text-xs font-medium text-amber-600">manual</span>}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">confidence {g.confidence}</p>
                  </div>
                </div>
                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <div>
                    <dt className="inline text-slate-400">Evidence </dt>
                    <dd className="inline tabular-nums">
                      {g.supportCount} most-critical · {g.categoryCount} category-only
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-400">Reach </dt>
                    <dd className="inline tabular-nums">
                      {g.sectors} sectors · {g.aiTypes} AI types
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-400">Safety-critical </dt>
                    <dd className="inline tabular-nums">{g.safetyCritical}</dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-400">Urgency votes </dt>
                    <dd className="inline tabular-nums">
                      near {g.timeframes.near} · mid {g.timeframes.mid} · long {g.timeframes.long}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
