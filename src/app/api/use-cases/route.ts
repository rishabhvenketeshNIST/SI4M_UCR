import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serializeUseCase } from "@/lib/serialize";
import { parseUseCasePayload, USE_CASE_ACTIONS, type UseCaseAction } from "@/lib/validation";
import { buildUseCaseWhere, readFiltersFromSearchParams } from "@/lib/queryFilters";
import { getSessionUserFromRequest, isApprovedUser } from "@/lib/auth";
import { summarizeWorkflow, visibilityWhere, type ListScope } from "@/lib/useCaseWorkflow";
import { syncFacets, writeDataFor } from "@/lib/useCaseStore";
import { sendUseCaseReviewRequestEmail } from "@/lib/email";

export const runtime = "nodejs";

// GET /api/use-cases — structured query endpoint.
// Every question flagged `filter` in the form definition is accepted as a
// repeated query param (match ANY selected value within a dimension;
// dimensions AND together). `scope`: public (default, published only) |
// mine (own, any status, with workflow summary) | all (admins).
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const user = await getSessionUserFromRequest(req);

  const scopeParam = params.get("scope") || "public";
  const scope: ListScope = scopeParam === "mine" || scopeParam === "all" ? scopeParam : "public";
  const visibility = visibilityWhere(scope, user);
  if (!visibility) {
    return NextResponse.json({ error: "Sign in with an approved account to use that scope." }, { status: 401 });
  }

  const AND = [...buildUseCaseWhere(readFiltersFromSearchParams(params)).AND, visibility];
  const status = params.get("status");
  if (scope !== "public" && status) AND.push({ status });

  const useCases = await prisma.useCase.findMany({ where: { AND }, orderBy: { updatedAt: "desc" } });

  if (scope === "public") {
    return NextResponse.json({ useCases: useCases.map(serializeUseCase) });
  }

  const revisions = await prisma.useCaseRevision.findMany({
    where: { useCaseId: { in: useCases.map((uc) => uc.id) } },
    orderBy: { updatedAt: "desc" },
    select: { useCaseId: true, status: true, reviewNote: true },
  });
  const latestByUseCase = new Map<string, { status: string; reviewNote: string | null }>();
  for (const r of revisions) if (!latestByUseCase.has(r.useCaseId)) latestByUseCase.set(r.useCaseId, r);

  return NextResponse.json({
    useCases: useCases.map((uc) => ({
      ...serializeUseCase(uc),
      workflow: summarizeWorkflow(uc, latestByUseCase.get(uc.id) ?? null),
    })),
  });
}

// POST /api/use-cases — create from the form. Body: { action: "draft" | "submit", answers }
// Requires an approved account; attribution comes from that account.
export async function POST(req: NextRequest) {
  const user = await getSessionUserFromRequest(req);
  if (!isApprovedUser(user)) {
    return NextResponse.json({ error: "Sign in with an approved account to submit a use case." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const action: UseCaseAction = USE_CASE_ACTIONS.includes(body.action) ? body.action : "draft";

  const parsed = parseUseCasePayload(body, action);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Validation failed", issues: { fieldErrors: parsed.errors } }, { status: 400 });
  }

  const submitting = action === "submit";
  const now = new Date();
  const created = await prisma.useCase.create({
    data: {
      ...(await writeDataFor(parsed.answers)),
      submitterName: user.name,
      submitterOrg: user.organization,
      submitterEmail: user.email,
      submittedByUserId: user.id,
      status: submitting ? "pending" : "draft",
      submittedAt: submitting ? now : null,
    },
  });
  await syncFacets(created.id, parsed.answers);

  let notification: { sent: boolean } | undefined;
  if (submitting) {
    const result = await sendUseCaseReviewRequestEmail({
      kind: "submission",
      title: created.title,
      submitterName: user.name,
      submitterEmail: user.email,
      submitterOrg: user.organization,
      reviewUrl: `${req.nextUrl.origin}/admin/reviews/submission/${created.id}`,
    });
    notification = { sent: result.sent };
  }

  return NextResponse.json(
    { useCase: serializeUseCase(created), workflow: summarizeWorkflow(created, null), notification },
    { status: 201 }
  );
}
