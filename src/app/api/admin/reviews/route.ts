import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserFromRequest, isAdmin } from "@/lib/auth";
import { parseAnswers } from "@/lib/serialize";
import { diffAnswers } from "@/lib/useCaseData";
import type { Answers } from "@/lib/formDefinition";

export const runtime = "nodejs";

export type ReviewItem = {
  kind: "submission" | "revision";
  /** The id to act on: the use case id for a submission, the revision id for a revision. */
  id: string;
  useCaseId: string;
  title: string;
  submitterName: string | null;
  submitterOrg: string | null;
  submittedAt: string | null;
  /** For revisions: how many fields differ from the published version. */
  changedFields?: number;
};

// GET /api/admin/reviews — everything waiting for an admin decision, oldest first.
export async function GET(req: NextRequest) {
  const user = await getSessionUserFromRequest(req);
  if (!isAdmin(user)) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  const [pendingUseCases, pendingRevisions] = await Promise.all([
    prisma.useCase.findMany({ where: { status: "pending" }, orderBy: { submittedAt: "asc" } }),
    prisma.useCaseRevision.findMany({
      where: { status: "pending" },
      orderBy: { submittedAt: "asc" },
      include: { useCase: true, createdBy: { select: { name: true, organization: true } } },
    }),
  ]);

  const items: ReviewItem[] = [
    ...pendingUseCases.map((uc) => ({
      kind: "submission" as const,
      id: uc.id,
      useCaseId: uc.id,
      title: uc.title,
      submitterName: uc.submitterName,
      submitterOrg: uc.submitterOrg,
      submittedAt: uc.submittedAt?.toISOString() ?? null,
    })),
    ...pendingRevisions.map((rev) => {
      let changed = 0;
      try {
        changed = diffAnswers(parseAnswers(rev.useCase.answers), parseAnswers(rev.data) as Answers).length;
      } catch {
        changed = 0;
      }
      return {
        kind: "revision" as const,
        id: rev.id,
        useCaseId: rev.useCaseId,
        title: rev.useCase.title,
        submitterName: rev.createdBy?.name ?? rev.useCase.submitterName,
        submitterOrg: rev.createdBy?.organization ?? rev.useCase.submitterOrg,
        submittedAt: rev.submittedAt?.toISOString() ?? null,
        changedFields: changed,
      };
    }),
  ].sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));

  return NextResponse.json({ items });
}
