import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serializeUseCase } from "@/lib/serialize";
import { parseUseCasePayload, USE_CASE_ACTIONS, type UseCaseAction } from "@/lib/validation";
import { getSessionUserFromRequest, isAdmin } from "@/lib/auth";
import { canEditUseCase, canViewUseCase, getLatestRevision, getOpenRevision, summarizeWorkflow } from "@/lib/useCaseWorkflow";
import { syncFacets, writeDataFor } from "@/lib/useCaseStore";
import { sendUseCaseReviewRequestEmail } from "@/lib/email";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

const notFound = () => NextResponse.json({ error: "Use case not found" }, { status: 404 });

// GET — published ones are public; drafts/pending only to owner or admin
// (same 404 as a non-existent id). Owners/admins also get the workflow
// summary and any open revision.
export async function GET(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const user = await getSessionUserFromRequest(req);
  const useCase = await prisma.useCase.findUnique({ where: { id } });
  if (!useCase || !canViewUseCase(useCase, user)) return notFound();

  if (!canEditUseCase(useCase, user)) {
    return NextResponse.json({ useCase: serializeUseCase(useCase) });
  }

  const latest = await getLatestRevision(id);
  const open = latest && (latest.status === "draft" || latest.status === "pending") ? latest : null;
  return NextResponse.json({
    useCase: serializeUseCase(useCase),
    workflow: summarizeWorkflow(useCase, latest),
    revision: open ? { id: open.id, status: open.status, data: JSON.parse(open.data), updatedAt: open.updatedAt } : null,
  });
}

// PUT — edit. Body: { action: "draft" | "submit", answers }
//   draft / pending use case  → row updated; "submit" makes it pending.
//   published, owner          → changes go into the one open revision.
//   published, admin          → applied directly.
export async function PUT(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const user = await getSessionUserFromRequest(req);
  const useCase = await prisma.useCase.findUnique({ where: { id } });
  if (!useCase || !canViewUseCase(useCase, user)) return notFound();
  if (!canEditUseCase(useCase, user)) {
    return NextResponse.json({ error: "You can only edit your own use cases." }, { status: 403 });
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
  const answers = parsed.answers;
  const submitting = action === "submit";
  const now = new Date();
  const origin = req.nextUrl.origin;

  if (useCase.status !== "published") {
    const becomesPending = submitting && useCase.status === "draft";
    const updated = await prisma.useCase.update({
      where: { id },
      data: {
        ...(await writeDataFor(answers)),
        status: submitting ? "pending" : useCase.status,
        submittedAt: submitting ? now : useCase.submittedAt,
        reviewNote: submitting ? null : useCase.reviewNote,
      },
    });
    await syncFacets(id, answers);

    let notification: { sent: boolean } | undefined;
    if (becomesPending) {
      const result = await sendUseCaseReviewRequestEmail({
        kind: "submission",
        title: updated.title,
        submitterName: updated.submitterName ?? user!.name,
        submitterEmail: updated.submitterEmail ?? user!.email,
        submitterOrg: updated.submitterOrg,
        reviewUrl: `${origin}/admin/reviews/submission/${updated.id}`,
      });
      notification = { sent: result.sent };
    }
    return NextResponse.json({ useCase: serializeUseCase(updated), workflow: summarizeWorkflow(updated, null), revision: null, notification });
  }

  if (isAdmin(user)) {
    const updated = await prisma.useCase.update({ where: { id }, data: await writeDataFor(answers) });
    await syncFacets(id, answers);
    const latest = await getLatestRevision(id);
    return NextResponse.json({ useCase: serializeUseCase(updated), workflow: summarizeWorkflow(updated, latest), revision: null });
  }

  const open = await getOpenRevision(id);
  const data = JSON.stringify(answers);
  const becomesPending = submitting && (!open || open.status === "draft");
  const revision = open
    ? await prisma.useCaseRevision.update({
        where: { id: open.id },
        data: { data, status: submitting ? "pending" : open.status, submittedAt: submitting ? now : open.submittedAt },
      })
    : await prisma.useCaseRevision.create({
        data: { useCaseId: id, data, status: submitting ? "pending" : "draft", submittedAt: submitting ? now : null, createdByUserId: user!.id },
      });

  let notification: { sent: boolean } | undefined;
  if (becomesPending) {
    const result = await sendUseCaseReviewRequestEmail({
      kind: "revision",
      title: (typeof answers.title === "string" && answers.title) || useCase.title,
      submitterName: user!.name,
      submitterEmail: user!.email,
      submitterOrg: user!.organization,
      reviewUrl: `${origin}/admin/reviews/revision/${revision.id}`,
    });
    notification = { sent: result.sent };
  }

  return NextResponse.json({
    useCase: serializeUseCase(useCase),
    workflow: summarizeWorkflow(useCase, revision),
    revision: { id: revision.id, status: revision.status, data: answers, updatedAt: revision.updatedAt },
    notification,
  });
}

// DELETE — owners may delete their own unpublished use cases; admins anything.
export async function DELETE(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const user = await getSessionUserFromRequest(req);
  const useCase = await prisma.useCase.findUnique({ where: { id } });
  if (!useCase || !canViewUseCase(useCase, user)) return notFound();
  if (!canEditUseCase(useCase, user)) {
    return NextResponse.json({ error: "You can only delete your own use cases." }, { status: 403 });
  }
  if (useCase.status === "published" && !isAdmin(user)) {
    return NextResponse.json(
      { error: "Published use cases can't be deleted by the submitter. Contact the admin if it should be taken down." },
      { status: 403 }
    );
  }
  await prisma.useCase.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
