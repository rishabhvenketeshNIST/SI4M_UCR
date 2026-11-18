import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest, isAdmin } from "@/lib/auth";
import { listGaps, rebuildGapRegister, categoryLabel } from "@/lib/gapIntelligence";
import { parseWeights, scoreGap, sensitivity } from "@/lib/prioritization";

export const runtime = "nodejs";

// GET /api/sdo/gaps?weights=<json> — the consolidated gap register with
// prioritization scores under the given (or default) weights, plus rank
// sensitivity across the built-in weight presets.
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("weights");
  let weights = parseWeights(undefined);
  if (raw) {
    try {
      weights = parseWeights(JSON.parse(raw));
    } catch {
      /* keep defaults */
    }
  }
  const gaps = await listGaps();
  const ranks = sensitivity(gaps.map((g) => ({ id: g.id, aggregates: g.aggregatesParsed })));
  const scored = gaps.map((g) => {
    const score = scoreGap(g.aggregatesParsed, weights);
    return {
      id: g.id,
      key: g.key,
      title: g.title,
      category: g.category,
      categoryLabel: categoryLabel(g.category),
      description: g.description,
      status: g.status,
      decidedTimeframe: g.decidedTimeframe,
      priorityOverride: g.priorityOverride,
      overrideJustification: g.overrideJustification,
      supportCount: g.aggregatesParsed.supportCount ?? 0,
      categoryCount: g.aggregatesParsed.categoryCount ?? 0,
      evidenceCount: g.evidenceCount,
      sectors: g.aggregatesParsed.sectors ?? [],
      aiTypes: g.aggregatesParsed.aiTypes ?? [],
      functions: g.aggregatesParsed.functions ?? [],
      timeframes: g.aggregatesParsed.timeframes ?? { near: 0, mid: 0, long: 0 },
      safetyCritical: g.aggregatesParsed.safetyCritical ?? 0,
      score,
      effectiveScore: g.priorityOverride ?? score.total,
      rankSensitivity: ranks[g.id] ?? {},
      updatedAt: g.updatedAt,
    };
  });
  scored.sort((a, b) => b.effectiveScore - a.effectiveScore || b.supportCount - a.supportCount);
  return NextResponse.json({ weights, gaps: scored });
}

// POST /api/sdo/gaps — rebuild the register from published use cases (admin).
export async function POST(req: NextRequest) {
  const user = await getSessionUserFromRequest(req);
  if (!isAdmin(user)) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  const summary = await rebuildGapRegister(user.id);
  return NextResponse.json({ summary });
}
