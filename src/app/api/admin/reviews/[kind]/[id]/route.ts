import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserFromRequest, isAdmin } from "@/lib/auth";
import { parseAnswers, serializeUseCase } from "@/lib/serialize";
import { validateAnswers } from "@/lib/validation";
import { questionLabel } from "@/lib/useCaseData";
import { syncFacets, writeDataFor } from "@/lib/useCaseStore";
import { sendUseCaseDecisionEmail } from "@/lib/email";

export const runtime = "nodejs";

type Params = { params: Promise<{ kind: string; id: string }> };

function describeErrors(errors: Record<string, string[]>): string {
  return Object.entries(errors)
    .map(([id, msgs]) => `${questionLabel(id)}: ${msgs[0]}`)
    .join("; ");
}

// POST /api/admin/reviews/[kind]/[id] — record an admin decision.
//   kind = "submission": [id] is a pending use case
//   kind = "revision":   [id] is a pending UseCaseRevision
// Body: { action: "approve" | "reject", note?: string }  (note required on reject)
export async function POST(req: NextRequest, { params }: Params) {
  const admin = await getSessionUserFromRequest(req);
  if (!isAdmin(admin)) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  const { kind, id } = await params;
  const body = await req.json().catch(() => null);
  const action = body?.action;
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 2000) : "";
  if (action !== "approve" && action !== "reject") {
    return NextResponse.json({ error: "action must be 'approve' or 'reject'." }, { status: 400 });
  }
  if (action === "reject" && !note) {
    return NextResponse.json({ error: "Please add a note explaining what should change." }, { status: 400 });
  }
  const approve = action === "approve";
  const now = new Date();
  const origin = req.nextUrl.origin;

  if (kind === "submission") {
    const useCase = await prisma.useCase.findUnique({ where: { id } });
    if (!useCase || useCase.status !== "pending") {
      return NextResponse.json({ error: "No pending submission with that id." }, { status: 404 });
    }

    let updated;
    if (approve) {
      const check = validateAnswers(parseAnswers(useCase.answers), "submit");
      if (!check.ok) {
        return NextResponse.json(
          { error: `This submission is missing required answers (${describeErrors(check.errors)}). Edit it first or request changes.` },
          { status: 400 }
        );
      }
      updated = await prisma.useCase.update({
        where: { id },
        data: { ...(await writeDataFor(check.answers)), status: "published", publishedAt: useCase.publishedAt ?? now, reviewNote: null },
      });
      await syncFacets(id, check.answers);
    } else {
      updated = await prisma.useCase.update({ where: { id }, data: { status: "draft", reviewNote: note } });
    }

    if (updated.submitterEmail) {
      await sendUseCaseDecisionEmail({
        to: updated.submitterEmail,
        kind: "submission",
        title: updated.title,
        decision: approve ? "approved" : "rejected",
        note,
        url: `${origin}/use-cases/${updated.id}`,
      });
    }
    return NextResponse.json({ useCase: serializeUseCase(updated) });
  }

  if (kind === "revision") {
    const revision = await prisma.useCaseRevision.findUnique({
      where: { id },
      include: { useCase: true, createdBy: { select: { email: true } } },
    });
    if (!revision || revision.status !== "pending") {
      return NextResponse.json({ error: "No pending revision with that id." }, { status: 404 });
    }

    let useCase = revision.useCase;
    if (approve) {
      const check = validateAnswers(parseAnswers(revision.data), "submit");
      if (!check.ok) {
        return NextResponse.json(
          { error: `These changes are missing required answers (${describeErrors(check.errors)}). Reject them with a note instead.` },
          { status: 400 }
        );
      }
      const data = await writeDataFor(check.answers);
      [useCase] = await prisma.$transaction([
        prisma.useCase.update({ where: { id: revision.useCaseId }, data: { ...data, reviewNote: null } }),
        prisma.useCaseRevision.update({
          where: { id },
          data: { status: "approved", reviewedAt: now, reviewedByUserId: admin.id, reviewNote: note || null },
        }),
      ]);
      await syncFacets(useCase.id, check.answers);
    } else {
      await prisma.useCaseRevision.update({
        where: { id },
        data: { status: "rejected", reviewedAt: now, reviewedByUserId: admin.id, reviewNote: note },
      });
    }

    const to = revision.createdBy?.email ?? useCase.submitterEmail;
    if (to) {
      await sendUseCaseDecisionEmail({
        to,
        kind: "revision",
        title: useCase.title,
        decision: approve ? "approved" : "rejected",
        note,
        url: `${origin}/use-cases/${useCase.id}`,
      });
    }
    return NextResponse.json({ useCase: serializeUseCase(useCase) });
  }

  return NextResponse.json({ error: "kind must be 'submission' or 'revision'." }, { status: 400 });
}
