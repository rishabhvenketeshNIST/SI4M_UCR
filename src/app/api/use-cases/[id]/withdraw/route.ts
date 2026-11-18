import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serializeUseCase } from "@/lib/serialize";
import { getSessionUserFromRequest } from "@/lib/auth";
import { canEditUseCase, canViewUseCase, getOpenRevision, summarizeWorkflow } from "@/lib/useCaseWorkflow";

export const runtime = "nodejs";

// POST /api/use-cases/[id]/withdraw — take a pending item out of the review
// queue without losing the content: a pending submission goes back to
// draft; a pending revision of a published use case goes back to a draft
// revision. Owner or admin.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUserFromRequest(req);
  const useCase = await prisma.useCase.findUnique({ where: { id } });
  if (!useCase || !canViewUseCase(useCase, user)) {
    return NextResponse.json({ error: "Use case not found" }, { status: 404 });
  }
  if (!canEditUseCase(useCase, user)) {
    return NextResponse.json({ error: "You can only withdraw your own submissions." }, { status: 403 });
  }

  if (useCase.status === "pending") {
    const updated = await prisma.useCase.update({ where: { id }, data: { status: "draft" } });
    return NextResponse.json({ useCase: serializeUseCase(updated), workflow: summarizeWorkflow(updated, null) });
  }

  if (useCase.status === "published") {
    const open = await getOpenRevision(id);
    if (open?.status === "pending") {
      const revision = await prisma.useCaseRevision.update({ where: { id: open.id }, data: { status: "draft" } });
      return NextResponse.json({ useCase: serializeUseCase(useCase), workflow: summarizeWorkflow(useCase, revision) });
    }
  }

  return NextResponse.json({ error: "Nothing is pending approval for this use case." }, { status: 400 });
}
