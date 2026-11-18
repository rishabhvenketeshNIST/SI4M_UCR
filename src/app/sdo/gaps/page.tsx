import { getSessionUser, isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { listGaps, categoryLabel } from "@/lib/gapIntelligence";
import { DEFAULT_WEIGHTS, scoreGap } from "@/lib/prioritization";
import GapRegisterClient, { type GapRow } from "./GapRegisterClient";

export const dynamic = "force-dynamic";

export default async function SdoGapsPage() {
  const user = await getSessionUser();
  const [gaps, lastRebuild] = await Promise.all([listGaps(), prisma.auditEvent.findFirst({ where: { action: "gaps.rebuild" }, orderBy: { createdAt: "desc" } })]);
  const rows: GapRow[] = gaps.map((g) => {
    const s = scoreGap(g.aggregatesParsed, DEFAULT_WEIGHTS);
    return {
      id: g.id,
      title: g.title,
      category: g.category,
      categoryLabel: categoryLabel(g.category),
      description: g.description,
      status: g.status,
      supportCount: g.aggregatesParsed.supportCount ?? 0,
      categoryCount: g.aggregatesParsed.categoryCount ?? 0,
      sectors: g.aggregatesParsed.sectors?.length ?? 0,
      aiTypes: g.aggregatesParsed.aiTypes?.length ?? 0,
      safetyCritical: g.aggregatesParsed.safetyCritical ?? 0,
      score: s.total,
      confidence: s.confidence,
      priorityOverride: g.priorityOverride,
      decidedTimeframe: g.decidedTimeframe,
      timeframes: g.aggregatesParsed.timeframes ?? { near: 0, mid: 0, long: 0 },
    };
  });
  return <GapRegisterClient rows={rows} admin={isAdmin(user)} lastRebuild={lastRebuild ? { at: lastRebuild.createdAt.toISOString(), detail: lastRebuild.detail } : null} />;
}
