import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serializeUseCase } from "@/lib/serialize";
import { getSessionUserFromRequest } from "@/lib/auth";
import { canEditUseCase, canViewUseCase, getLatestRevision, getOpenRevision, summarizeWorkflow } from "@/lib/useCaseWorkflow";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

// GET /api/use-cases/[id]/revision — the open (draft or pending) revision of
// a published use case, if any. Owner or admin.
export async function GET(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const user = await getSessionUserFromRequest(req);
  const useCase = await prisma.useCase.findUnique({ where: { id } });
  if (!useCase || !canViewUseCase(useCase, user) || !canEditUseCase(useCase, user)) {
    return NextResponse.json({ error: "Use case not found" }, { status: 404 });
  }
  const open = await getOpenRevision(id);
  return NextResponse.json({
    revision: open ? { id: open.id, status: open.status, data: JSON.parse(open.data), updatedAt: open.updatedAt } : null,
  });
}

// DELETE /api/use-cases/[id]/revision — discard the open revision (the
// owner's unapproved changes to a published use case). The published
// version is unaffected. Owner or admin.
export async function DELETE(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const user = await getSessionUserFromRequest(req);
  const useCase = await prisma.useCase.findUnique({ where: { id } });
  if (!useCase || !canViewUseCase(useCase, user)) {
    return NextResponse.json({ error: "Use case not found" }, { status: 404 });
  }
  if (!canEditUseCase(useCase, user)) {
    return NextResponse.json({ error: "You can only discard changes to your own use cases." }, { status: 403 });
  }

  const open = await getOpenRevision(id);
  if (!open) return NextResponse.json({ error: "There are no unapproved changes to discard." }, { status: 400 });

  await prisma.useCaseRevision.delete({ where: { id: open.id } });
  const latest = await getLatestRevision(id);
  return NextResponse.json({ useCase: serializeUseCase(useCase), workflow: summarizeWorkflow(useCase, latest) });
}
