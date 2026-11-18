import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserFromRequest, isApprovedUser } from "@/lib/auth";
import { getGap } from "@/lib/gapIntelligence";
import { buildTechnicalPackage, PACKAGE_PROMPT_VERSION, type TechnicalPackage } from "@/lib/contributions";
import { carryOver, guidanceText, parseEdits, parseReviews } from "@/lib/packageReview";
import { logAudit } from "@/lib/audit";
import { serializePackage } from "./serialize";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

// GET /api/sdo/gaps/[id]/package — latest technical evidence package with
// its review state.
export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const pkg = await prisma.gapPackage.findFirst({ where: { gapId: id }, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ package: pkg ? serializePackage(pkg) : null });
}

// POST /api/sdo/gaps/[id]/package { fromPackageId? } — generate a package
// (approved account). With fromPackageId, the previous package's reviewer
// verdicts and notes guide the model, and its accepted sections are carried
// over unchanged. Evidence sections are deterministic; draft sections are
// stored with provider, model and prompt version.
export async function POST(req: NextRequest, { params }: Params) {
  const user = await getSessionUserFromRequest(req);
  if (!isApprovedUser(user)) return NextResponse.json({ error: "Sign in with an approved account to generate a package." }, { status: 401 });
  const { id } = await params;
  const gap = await getGap(id);
  if (!gap) return NextResponse.json({ error: "Gap not found" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { fromPackageId?: unknown };

  let guidance: { revisionOf: string; text: string } | undefined;
  let inherited: ReturnType<typeof carryOver> = { edits: {}, reviews: {} };
  if (typeof body.fromPackageId === "string") {
    const prev = await prisma.gapPackage.findFirst({ where: { id: body.fromPackageId, gapId: id } });
    if (!prev) return NextResponse.json({ error: "Previous package not found for this gap." }, { status: 404 });
    const prevContent = JSON.parse(prev.content) as TechnicalPackage;
    const edits = parseEdits(prev.reviewedContent);
    const reviews = parseReviews(prev.sectionReviews);
    guidance = { revisionOf: prev.id, text: guidanceText(prevContent.draft, edits, reviews) };
    inherited = carryOver(prevContent.draft, edits, reviews);
  }

  const content = await buildTechnicalPackage(gap, guidance);
  const pkg = await prisma.gapPackage.create({
    data: {
      gapId: id,
      content: JSON.stringify(content),
      provider: content.provenance?.provider ?? "none",
      model: content.provenance?.model ?? "none",
      promptVersion: PACKAGE_PROMPT_VERSION,
      createdByUserId: user.id,
      revisionOfId: guidance?.revisionOf ?? null,
      reviewedContent: Object.keys(inherited.edits).length ? JSON.stringify(inherited.edits) : null,
      sectionReviews: Object.keys(inherited.reviews).length ? JSON.stringify(inherited.reviews) : null,
      status: Object.keys(inherited.reviews).length ? "under_review" : "draft",
    },
  });
  await logAudit(user.id, guidance ? "package.regenerate" : "package.generate", id, { packageId: pkg.id, provider: pkg.provider, model: pkg.model, revisionOf: guidance?.revisionOf, carriedSections: Object.keys(inherited.reviews), draftError: content.draftError });
  return NextResponse.json({ package: serializePackage(pkg) }, { status: 201 });
}
