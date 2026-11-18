import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserFromRequest } from "@/lib/auth";
import { parseAnswers } from "@/lib/serialize";
import { canViewUseCase } from "@/lib/useCaseWorkflow";
import { buildApplicabilityView } from "@/lib/standardsMapping";

export const runtime = "nodejs";

// GET /api/use-cases/[id]/standards — standards applicability view:
// reported use / reported limitation / potential applicability / coverage
// gap, with the submitter's own limitation and gap text. Same visibility as
// the use case.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUserFromRequest(req);
  const useCase = await prisma.useCase.findUnique({ where: { id } });
  if (!useCase || !canViewUseCase(useCase, user)) return NextResponse.json({ error: "Use case not found" }, { status: 404 });
  return NextResponse.json({ applicability: buildApplicabilityView(parseAnswers(useCase.answers)) });
}
