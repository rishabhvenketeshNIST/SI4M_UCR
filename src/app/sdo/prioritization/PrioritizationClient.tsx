"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Criterion, CriterionKey, GapScore, Weights } from "@/lib/prioritization";
import { EmptyState, PageHeader, Pill, Provenance, Section, btnSecondary } from "@/components/sdo/Widgets";
import DownloadLink from "@/components/sdo/DownloadLink";

type RankedGap = {
  id: string;
  title: string;
  category: string;
  categoryLabel: string;
  status: string;
  supportCount: number;
  categoryCount: number;
  priorityOverride: number | null;
  overrideJustification: string | null;
  score: GapScore;
  effectiveScore: number;
  presetRanks: Record<string, number>;
  rank: number;
};

export default function PrioritizationClient({ criteria, presets, defaults, hasGaps }: { criteria: Criterion[]; presets: Record<string, Weights>; defaults: Weights; hasGaps: boolean }) {
  const [weights, setWeights] = useState<Weights>(defaults);
  const [preset, setPreset] = useState<string>("balanced");
  const [gaps, setGaps] = useState<RankedGap[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showCandidates, setShowCandidates] = useState(true);

  const load = useCallback(async (w: Weights) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/sdo/prioritization", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ weights: w }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Scoring failed");
      setGaps(data.gaps);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Scoring failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hasGaps) return;
    const t = setTimeout(() => load(weights), 150);
    return () => clearTimeout(t);
  }, [weights, load, hasGaps]);

  function setWeight(k: CriterionKey, v: number) {
    setPreset("custom");
    setWeights((w) => ({ ...w, [k]: v }));
  }

  function applyPreset(name: string) {
    setPreset(name);
    if (presets[name]) setWeights(presets[name]);
  }

  const visible = useMemo(() => (showCandidates ? gaps : gaps.filter((g) => g.status !== "candidate")), [gaps, showCandidates]);
  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);
  const presetNames = Object.keys(presets);
  const weightsQs = encodeURIComponent(JSON.stringify(weights));

  if (!hasGaps) {
    return (
      <div className="py-8">
        <PageHeader title="Prioritization">Transparent weighted scoring of consolidated standards gaps.</PageHeader>
        <div className="mt-6">
          <EmptyState title="No gaps to score">
            Build the <Link href="/sdo/gaps" className="underline">gap register</Link> first.
          </EmptyState>
        </div>
      </div>
    );
  }

  return (
    <div className="py-8">
      <PageHeader
        title="Prioritization"
        actions={
          <DownloadLink href={`/api/sdo/export/gaps?format=csv`} className={btnSecondary}>
            Export assessment (CSV)
          </DownloadLink>
        }
      >
        Each gap is scored 0–100 as a weighted average of ten criteria, every one of which is a documented, deterministic function of the supporting use cases (hover a criterion for its definition). Adjust the weights or pick a preset; the ranking recomputes instantly. Scores are decision support for a committee, not a verdict, and reviewers may record a manual override with a justification.
      </PageHeader>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <Section title="Weights" intro={`Relative importance of each criterion (sum ${totalWeight.toFixed(1)}).`} aside={<Provenance kind="computed" />}>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {presetNames.map((p) => (
              <button key={p} type="button" onClick={() => applyPreset(p)} className={`rounded-full px-2.5 py-1 text-xs font-medium ${preset === p ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"}`}>
                {p}
              </button>
            ))}
            {preset === "custom" && <Pill tone="amber">custom</Pill>}
          </div>
          <ul className="space-y-2.5">
            {criteria.map((c) => (
              <li key={c.key} title={c.description}>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-700 dark:text-slate-200">{c.label}</span>
                  <span className="tabular-nums text-slate-500">{weights[c.key].toFixed(1)}</span>
                </div>
                <input type="range" min={0} max={4} step={0.5} value={weights[c.key]} onChange={(e) => setWeight(c.key, Number(e.target.value))} className="mt-0.5 w-full accent-blue-600" aria-label={`${c.label} weight`} />
                <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">{c.description}</p>
              </li>
            ))}
          </ul>
        </Section>

        <div className="lg:col-span-2">
          <Section
            title={`Ranking (${visible.length})`}
            intro="“Rank under presets” shows where each gap lands under every built-in preset — a stable rank across presets means the priority does not depend on the weighting."
            aside={
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={showCandidates} onChange={(e) => setShowCandidates(e.target.checked)} />
                include unreviewed candidates
              </label>
            }
          >
            {error && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">{error}</p>}
            <p className="mb-2 text-xs text-slate-500">
              {loading ? "Recomputing…" : `Scored under ${preset === "custom" ? "custom weights" : `the ${preset} preset`}.`}{" "}
              <Link href={`/sdo/roadmap?weights=${weightsQs}`} className="text-blue-600 hover:underline dark:text-blue-400">
                Open roadmap with these weights →
              </Link>
            </p>
            <ol className="divide-y divide-slate-100 dark:divide-slate-800">
              {visible.map((g) => {
                const open = expanded === g.id;
                return (
                  <li key={g.id} id={g.id} className="py-2.5">
                    <div className="flex items-start gap-3">
                      <span className="w-7 shrink-0 pt-0.5 text-right text-sm tabular-nums text-slate-400">{g.rank}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/sdo/gaps/${g.id}`} className="font-medium text-slate-900 hover:text-blue-600 hover:underline dark:text-white dark:hover:text-blue-400">
                            {g.title}
                          </Link>
                          <span className="text-xs text-slate-500">{g.categoryLabel}</span>
                          {g.status === "candidate" && <Pill tone="amber">candidate</Pill>}
                          {g.status === "approved" && <Pill tone="green">approved</Pill>}
                          {g.priorityOverride != null && (
                            <Pill tone="amber" title={g.overrideJustification ?? ""}>
                              manual {g.priorityOverride} (computed {g.score.total})
                            </Pill>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            {g.supportCount} most-critical · {g.categoryCount} category-only
                          </span>
                          <span>confidence {g.score.confidence}</span>
                          <span className="tabular-nums" title="Rank under each preset">
                            rank under presets: {presetNames.map((p) => `${p} #${g.presetRanks[p] ?? "–"}`).join(" · ")}
                          </span>
                          <button type="button" onClick={() => setExpanded(open ? null : g.id)} className="text-blue-600 hover:underline dark:text-blue-400">
                            {open ? "hide breakdown" : "show breakdown"}
                          </button>
                        </div>
                        {open && (
                          <table className="mt-2 w-full text-xs">
                            <thead className="text-left text-slate-500">
                              <tr>
                                <th className="py-1 font-medium">Criterion</th>
                                <th className="py-1 text-right font-medium">Value</th>
                                <th className="py-1 text-right font-medium">Weight</th>
                                <th className="py-1 text-right font-medium">Contribution</th>
                                <th className="py-1 pl-3 font-medium">Why</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {g.score.criteria.map((c) => (
                                <tr key={c.key}>
                                  <td className="py-1 text-slate-700 dark:text-slate-200">{criteria.find((x) => x.key === c.key)?.label ?? c.key}</td>
                                  <td className="py-1 text-right tabular-nums">{c.value.toFixed(2)}</td>
                                  <td className="py-1 text-right tabular-nums">{c.weight.toFixed(1)}</td>
                                  <td className="py-1 text-right tabular-nums">{c.contribution.toFixed(1)}</td>
                                  <td className="py-1 pl-3 text-slate-500 dark:text-slate-400">{c.explanation}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                      <div className="w-20 shrink-0 text-right">
                        <span className="text-xl font-semibold tabular-nums text-slate-900 dark:text-white">{g.effectiveScore}</span>
                        <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                          <div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${g.effectiveScore}%` }} />
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Section>
        </div>
      </div>
    </div>
  );
}
