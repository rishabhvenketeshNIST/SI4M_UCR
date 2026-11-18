import { NextRequest, NextResponse } from "next/server";
import { listGaps, categoryLabel } from "@/lib/gapIntelligence";
import { CRITERIA, DEFAULT_WEIGHTS, WEIGHT_PRESETS, parseWeights, scoreGap, sensitivity } from "@/lib/prioritization";
import { readFiltersFromBody } from "@/lib/queryFilters";
import { loadDocs } from "@/lib/sdoAnalytics";

export const runtime = "nodejs";

// GET /api/sdo/prioritization — criteria definitions, presets and defaults.
export async function GET() {
  return NextResponse.json({ criteria: CRITERIA, presets: WEIGHT_PRESETS, defaults: DEFAULT_WEIGHTS });
}

// POST /api/sdo/prioritization { weights?, includeMerged?, <facet filters>? }
// Scores every gap under the given weights. Optional facet filters restrict
// the ranking to gaps with at least one supporting use case in that scope
// (the aggregates themselves stay repository-wide so scores are comparable).
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const weights = parseWeights(body.weights);
  const filters = readFiltersFromBody(body);
  const scopeIds = Object.keys(filters).length ? new Set((await loadDocs(filters)).map((d) => d.id)) : null;
  const all = await listGaps();
  const active = all.filter((g) => body.includeMerged === true || (g.status !== "merged" && g.status !== "dismissed"));
  const ranks = sensitivity(active.map((g) => ({ id: g.id, aggregates: g.aggregatesParsed })));
  const gaps = active.map((g) => {
    const score = scoreGap(g.aggregatesParsed, weights);
    return {
      id: g.id,
      title: g.title,
      category: g.category,
      categoryLabel: categoryLabel(g.category),
      status: g.status,
      supportCount: g.aggregatesParsed.supportCount ?? 0,
      categoryCount: g.aggregatesParsed.categoryCount ?? 0,
      priorityOverride: g.priorityOverride,
      overrideJustification: g.overrideJustification,
      score,
      effectiveScore: g.priorityOverride ?? score.total,
      presetRanks: ranks[g.id] ?? {},
    };
  });
  gaps.sort((a, b) => b.effectiveScore - a.effectiveScore || b.supportCount - a.supportCount || a.title.localeCompare(b.title));
  const ranked = gaps.map((g, i) => ({ ...g, rank: i + 1 }));
  // Scope filter is applied after ranking so the rank numbers stay global.
  const visible = scopeIds ? await filterByScope(ranked, scopeIds) : ranked;
  return NextResponse.json({ weights, total: ranked.length, gaps: visible });
}

async function filterByScope<T extends { id: string }>(gaps: T[], scopeIds: Set<string>): Promise<T[]> {
  const { prisma } = await import("@/lib/prisma");
  const links = await prisma.standardsGapUseCase.findMany({ where: { gapId: { in: gaps.map((g) => g.id) }, useCaseId: { in: [...scopeIds] } }, select: { gapId: true } });
  const keep = new Set(links.map((l) => l.gapId));
  return gaps.filter((g) => keep.has(g.id));
}
