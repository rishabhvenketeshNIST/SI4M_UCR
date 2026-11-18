import Link from "next/link";
import type { ReactNode } from "react";
import type { CrossTab, Row } from "@/lib/sdoAnalytics";

// Shared building blocks for the SDO intelligence pages. Everything here is
// a server-safe presentational component; counts come in already computed.

/** Link into Browse & Search with the given facet filters pre-applied. */
export function browseHref(filter: Record<string, string | string[] | undefined> | undefined, extra?: Record<string, string>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filter ?? {})) if (v !== undefined) for (const x of Array.isArray(v) ? v : [v]) p.append(k, x);
  for (const [k, v] of Object.entries(extra ?? {})) p.append(k, v);
  const qs = p.toString();
  return qs ? `/browse?${qs}` : "/browse";
}

export type ProvenanceKind = "computed" | "submitter" | "inferred" | "ai" | "reviewed";

const PROVENANCE: Record<ProvenanceKind, { label: string; title: string; cls: string }> = {
  computed: { label: "Computed", title: "Deterministic count or score derived from the published use cases", cls: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
  submitter: { label: "Submitter-reported", title: "Taken verbatim from what submitters entered; not independently verified", cls: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200" },
  inferred: { label: "Inferred", title: "Derived by a documented rule (e.g. standards applicability, text clustering); review before relying on it", cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" },
  ai: { label: "AI-drafted", title: "Drafted by a language model from the evidence shown; requires human review", cls: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200" },
  reviewed: { label: "Human-reviewed", title: "A reviewer recorded a decision on this item", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200" },
};

export function Provenance({ kind, className = "" }: { kind: ProvenanceKind; className?: string }) {
  const p = PROVENANCE[kind];
  return (
    <span title={p.title} className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${p.cls} ${className}`}>
      {p.label}
    </span>
  );
}

export function Pill({ children, tone = "slate", title }: { children: ReactNode; tone?: "slate" | "blue" | "green" | "amber" | "red" | "violet"; title?: string }) {
  const cls = {
    slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    blue: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200",
    green: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
    red: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
    violet: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200",
  }[tone];
  return (
    <span title={title} className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>
      {children}
    </span>
  );
}

export function Section({ title, intro, children, aside, id }: { title: string; intro?: ReactNode; children: ReactNode; aside?: ReactNode; id?: string }) {
  return (
    <section id={id} className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
          {intro && <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">{intro}</p>}
        </div>
        {aside}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function StatTile({ label, value, hint, href }: { label: string; value: ReactNode; hint?: string; href?: string }) {
  const body = (
    <>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </>
  );
  const cls = "rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900";
  return href ? (
    <Link href={href} className={`${cls} block hover:border-blue-400 dark:hover:border-blue-500`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Horizontal bar list. Each row links to Browse with its filter when it has one. */
export function BarList({ rows, total, limit, hideZero = true, emptyText = "No data yet.", linkRows = true }: { rows: Row[]; total?: number; limit?: number; hideZero?: boolean; emptyText?: string; linkRows?: boolean }) {
  const visible = (hideZero ? rows.filter((r) => r.count > 0) : rows).slice(0, limit ?? rows.length);
  if (visible.length === 0) return <p className="text-sm text-slate-500 dark:text-slate-400">{emptyText}</p>;
  const max = Math.max(...visible.map((r) => r.count), 1);
  return (
    <ul className="space-y-1.5">
      {visible.map((r) => {
        const pct = Math.round((r.count / max) * 100);
        const share = total ? Math.round((r.count / total) * 100) : null;
        const label = (
          <span className="truncate" title={r.label}>
            {r.label}
          </span>
        );
        return (
          <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-200">
                {linkRows && r.filter ? (
                  <Link href={browseHref(r.filter)} className="truncate hover:text-blue-600 hover:underline dark:hover:text-blue-400" title={`Browse use cases: ${r.label}`}>
                    {r.label}
                  </Link>
                ) : (
                  label
                )}
              </div>
              <div className="mt-0.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
              </div>
            </div>
            <div className="w-16 text-right tabular-nums text-slate-600 dark:text-slate-300">
              {r.count}
              {share !== null && <span className="ml-1 text-xs text-slate-400">{share}%</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Row × column count matrix with intensity shading. */
export function CrossTabTable({ tab, rowFilterKey, colFilterKey, hideEmptyRows = true }: { tab: CrossTab; rowFilterKey?: string; colFilterKey?: string; hideEmptyRows?: boolean }) {
  const rows = tab.rows.map((r, i) => ({ r, cells: tab.cells[i] })).filter(({ cells }) => !hideEmptyRows || cells.some((c) => c > 0));
  if (rows.length === 0) return <p className="text-sm text-slate-500 dark:text-slate-400">No data yet.</p>;
  const max = Math.max(...rows.flatMap((x) => x.cells), 1);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr>
            <th className="sticky left-0 bg-white py-1 pr-2 text-left font-medium text-slate-500 dark:bg-slate-900 dark:text-slate-400" />
            {tab.cols.map((c) => (
              <th key={c.key} className="px-1 py-1 text-center font-medium text-slate-500 dark:text-slate-400" title={c.label}>
                <span className="inline-block max-w-[7rem] truncate align-bottom">{c.label}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ r, cells }) => (
            <tr key={r.key}>
              <th className="sticky left-0 max-w-[14rem] truncate bg-white py-1 pr-2 text-left font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-200" title={r.label}>
                {r.label}
              </th>
              {cells.map((v, j) => {
                const alpha = v === 0 ? 0 : 0.15 + 0.7 * (v / max);
                const filter: Record<string, string> = {};
                if (rowFilterKey) filter[rowFilterKey] = r.key;
                if (colFilterKey) filter[colFilterKey] = tab.cols[j].key;
                const cell = (
                  <span className="block rounded px-1 py-1 text-center tabular-nums" style={{ backgroundColor: `rgba(59,130,246,${alpha})`, color: alpha > 0.55 ? "white" : undefined }}>
                    {v || ""}
                  </span>
                );
                return (
                  <td key={tab.cols[j].key} className="p-0.5">
                    {v > 0 && rowFilterKey && colFilterKey ? (
                      <Link href={browseHref(filter)} title={`${r.label} × ${tab.cols[j].label}: ${v} use cases`}>
                        {cell}
                      </Link>
                    ) : (
                      cell
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
      <p className="font-medium text-slate-700 dark:text-slate-200">{title}</p>
      <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">{children}</div>
    </div>
  );
}

export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{title}</h1>
        {children && <p className="mt-2 max-w-3xl text-slate-600 dark:text-slate-300">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export const btnPrimary = "rounded-md bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";
export const btnSecondary = "rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 disabled:opacity-50";
