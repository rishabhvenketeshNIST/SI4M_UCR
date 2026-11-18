import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserFromRequest, isAdmin } from "@/lib/auth";
import { getGap, relatedGaps, categoryLabel } from "@/lib/gapIntelligence";
import { parseWeights, scoreGap } from "@/lib/prioritization";
import { parseAnswers } from "@/lib/serialize";
import { logAudit } from "@/lib/audit";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

// GET /api/sdo/gaps/[id] — one consolidated gap with its evidence (use
// cases, source and confidence of each link, the submitters' own gap
// statements), its score breakdown and related-gap suggestions.
export async function GET(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const gap = await getGap(id);
  if (!gap) return NextResponse.json({ error: "Gap not found" }, { status: 404 });
  const raw = req.nextUrl.searchParams.get("weights");
  let weights = parseWeights(undefined);
  if (raw) {
    try {
      weights = parseWeights(JSON.parse(raw));
    } catch {
      /* defaults */
    }
  }
  const packages = await prisma.gapPackage.findMany({ where: { gapId: id }, orderBy: { createdAt: "desc" }, select: { id: true, provider: true, model: true, promptVersion: true, createdAt: true } });
  return NextResponse.json({
    gap: {
      id: gap.id,
      key: gap.key,
      title: gap.title,
      category: gap.category,
      categoryLabel: categoryLabel(gap.category),
      description: gap.description,
      status: gap.status,
      reviewNote: gap.reviewNote,
      reviewedAt: gap.reviewedAt,
      mergedIntoId: gap.mergedIntoId,
      priorityOverride: gap.priorityOverride,
      overrideJustification: gap.overrideJustification,
      decidedTimeframe: gap.decidedTimeframe,
      decisionNote: gap.decisionNote,
      aggregates: gap.aggregatesParsed,
      updatedAt: gap.updatedAt,
    },
    score: scoreGap(gap.aggregatesParsed, weights),
    evidence: gap.useCases.map((l) => {
      const a = parseAnswers(l.useCase.answers);
      return {
        useCaseId: l.useCase.id,
        title: l.useCase.title,
        summary: l.useCase.summary,
        source: l.source,
        confidence: l.confidence,
        gapDetail: typeof a.gapDetail === "string" ? a.gapDetail : "",
        standardsShortfall: typeof a.standardsShortfall === "string" ? a.standardsShortfall : "",
        currentAlternative: typeof a.currentAlternative === "string" ? a.currentAlternative : "",
        maturity: a.maturity,
        outcome: a.outcomeClassification,
        safetyCritical: a.safetyCritical === "yes",
      };
    }),
    related: await relatedGaps(id),
    packages,
  });
}

// PATCH /api/sdo/gaps/[id] — human review (admin). Body may include:
//   { status, reviewNote }                      review decision
//   { priorityOverride, overrideJustification }  manual priority (0–100) with reason
//   { decidedTimeframe, decisionNote }           roadmap decision (near|mid|long|null)
//   { mergedIntoId }                             mark as merged into another gap
//   { title, description }                       edit wording
export async function PATCH(req: NextRequest, { params }: Params) {
  const user = await getSessionUserFromRequest(req);
  if (!isAdmin(user)) return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const data: Record<string, unknown> = {};
  const actions: string[] = [];
  if (typeof body.status === "string") {
    if (!["candidate", "reviewed", "approved", "merged", "dismissed"].includes(body.status)) return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    data.status = body.status;
    data.reviewNote = typeof body.reviewNote === "string" ? body.reviewNote.slice(0, 2000) : null;
    data.reviewedByUserId = user.id;
    data.reviewedAt = new Date();
    if (body.status === "merged") data.mergedIntoId = typeof body.mergedIntoId === "string" ? body.mergedIntoId : null;
    actions.push("gap.review");
  }
  if ("priorityOverride" in body) {
    const v = body.priorityOverride;
    if (v === null) {
      data.priorityOverride = null;
      data.overrideJustification = null;
    } else {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 100) return NextResponse.json({ error: "priorityOverride must be 0–100 or null" }, { status: 400 });
      if (typeof body.overrideJustification !== "string" || !body.overrideJustification.trim()) return NextResponse.json({ error: "A justification is required for a manual priority." }, { status: 400 });
      data.priorityOverride = n;
      data.overrideJustification = body.overrideJustification.slice(0, 2000);
    }
    actions.push("gap.override");
  }
  if ("decidedTimeframe" in body) {
    const t = body.decidedTimeframe;
    if (t !== null && !["near", "mid", "long"].includes(String(t))) return NextResponse.json({ error: "decidedTimeframe must be near, mid, long or null" }, { status: 400 });
    data.decidedTimeframe = t;
    data.decisionNote = typeof body.decisionNote === "string" ? body.decisionNote.slice(0, 2000) : null;
    actions.push("gap.decide");
  }
  if (typeof body.title === "string" && body.title.trim()) data.title = body.title.trim().slice(0, 300);
  if (typeof body.description === "string" && body.description.trim()) data.description = body.description.trim().slice(0, 4000);
  if (Object.keys(data).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  const updated = await prisma.standardsGap.update({ where: { id }, data });
  for (const a of actions.length ? actions : ["gap.edit"]) await logAudit(user.id, a, id, data);
  return NextResponse.json({ gap: updated });
}
