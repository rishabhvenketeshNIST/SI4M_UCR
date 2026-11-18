import { listGaps, categoryLabel } from "@/lib/gapIntelligence";
import { DEFAULT_WEIGHTS, scoreGap, type Weights } from "@/lib/prioritization";

export type Timeframe = "near" | "mid" | "long";
export const TIMEFRAMES: Timeframe[] = ["near", "mid", "long"];
export const TIMEFRAME_LABELS: Record<Timeframe, string> = { near: "Near-term (0–2 years)", mid: "Mid-term (2–5 years)", long: "Long-term (5+ years)" };

export type RoadmapItem = {
  id: string;
  title: string;
  category: string;
  categoryLabel: string;
  status: string;
  score: number;
  effectiveScore: number;
  priorityOverride: number | null;
  supportCount: number;
  categoryCount: number;
  timeframe: Timeframe;
  basis: "decided" | "votes" | "default";
  votes: { near: number; mid: number; long: number };
  decisionNote: string | null;
  sectors: number;
  safetyCritical: number;
  dependencies: string[]; // titles of related approved/reviewed gaps that may need to come first (same category, nearer timeframe)
};

export type Roadmap = { timeframes: Record<Timeframe, RoadmapItem[]>; excluded: { id: string; title: string; status: string }[]; counts: Record<Timeframe, number> };

/** Timeframe for a gap: the reviewer's decision when one exists, otherwise
 *  the plurality of submitter votes (ties go to the nearer term), otherwise
 *  mid-term. Deterministic. */
export function resolveTimeframe(g: { decidedTimeframe: string | null; votes: { near: number; mid: number; long: number } }): { timeframe: Timeframe; basis: RoadmapItem["basis"] } {
  if (g.decidedTimeframe && TIMEFRAMES.includes(g.decidedTimeframe as Timeframe)) return { timeframe: g.decidedTimeframe as Timeframe, basis: "decided" };
  const total = g.votes.near + g.votes.mid + g.votes.long;
  if (total === 0) return { timeframe: "mid", basis: "default" };
  let best: Timeframe = "near";
  for (const t of TIMEFRAMES) if (g.votes[t] > g.votes[best]) best = t;
  return { timeframe: best, basis: "votes" };
}

/** Build the roadmap from the gap register. Merged and dismissed gaps are
 *  excluded; candidates are included but flagged by status so a reader can
 *  tell reviewed items from unreviewed ones. */
export async function buildRoadmap(weights: Weights = DEFAULT_WEIGHTS, opts: { approvedOnly?: boolean } = {}): Promise<Roadmap> {
  const gaps = await listGaps();
  const items: RoadmapItem[] = [];
  const excluded: Roadmap["excluded"] = [];
  for (const g of gaps) {
    if (g.status === "merged" || g.status === "dismissed" || (opts.approvedOnly && g.status !== "approved")) {
      excluded.push({ id: g.id, title: g.title, status: g.status });
      continue;
    }
    const a = g.aggregatesParsed;
    const votes = a.timeframes ?? { near: 0, mid: 0, long: 0 };
    const { timeframe, basis } = resolveTimeframe({ decidedTimeframe: g.decidedTimeframe, votes });
    const s = scoreGap(a, weights);
    items.push({
      id: g.id,
      title: g.title,
      category: g.category,
      categoryLabel: categoryLabel(g.category),
      status: g.status,
      score: s.total,
      effectiveScore: g.priorityOverride ?? s.total,
      priorityOverride: g.priorityOverride,
      supportCount: a.supportCount ?? 0,
      categoryCount: a.categoryCount ?? 0,
      timeframe,
      basis,
      votes,
      decisionNote: g.decisionNote,
      sectors: a.sectors?.length ?? 0,
      safetyCritical: a.safetyCritical ?? 0,
      dependencies: [],
    });
  }
  // Simple dependency hint: a later-term gap in the same category depends on
  // the nearer-term gaps of that category (foundational work first).
  const order: Record<Timeframe, number> = { near: 0, mid: 1, long: 2 };
  for (const it of items) {
    it.dependencies = items.filter((o) => o.id !== it.id && o.category === it.category && order[o.timeframe] < order[it.timeframe]).map((o) => o.title);
  }
  const timeframes: Record<Timeframe, RoadmapItem[]> = { near: [], mid: [], long: [] };
  for (const it of items) timeframes[it.timeframe].push(it);
  for (const t of TIMEFRAMES) timeframes[t].sort((x, y) => y.effectiveScore - x.effectiveScore || y.supportCount - x.supportCount || x.title.localeCompare(y.title));
  return { timeframes, excluded, counts: { near: timeframes.near.length, mid: timeframes.mid.length, long: timeframes.long.length } };
}
