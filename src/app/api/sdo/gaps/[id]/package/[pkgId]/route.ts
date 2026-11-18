import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserFromRequest, isAdmin, isApprovedUser } from "@/lib/auth";
import { PACKAGE_STATUSES, parseEdits, parseReviews, sectionDef, validateSectionValue, type DraftKey, type PackageStatus } from "@/lib/packageReview";
import { logAudit } from "@/lib/audit";
import { serializePackage } from "../serialize";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string; pkgId: string }> };

// GET /api/sdo/gaps/[id]/package/[pkgId] — one package with review state.
export async function GET(_req: NextRequest, { params }: Params) {
  const { id, pkgId } = await params;
  const pkg = await prisma.gapPackage.findFirst({ where: { id: pkgId, gapId: id } });
  if (!pkg) return NextResponse.json({ error: "Package not found" }, { status: 404 });
  return NextResponse.json({ package: serializePackage(pkg) });
}

// PATCH /api/sdo/gaps/[id]/package/[pkgId] — review a package (approved account).
//   { section, value }            replace a draft section with reviewer text (the model's text is kept)
//   { section, value: null }      revert a section to the model's text
//   { section, state, note? }     verdict: pending | accepted | needsWork, with an optional note
//   { status }                    draft | under_review | approved (approved requires admin)
export async function PATCH(req: NextRequest, { params }: Params) {
  const user = await getSessionUserFromRequest(req);
  if (!isApprovedUser(user)) return NextResponse.json({ error: "Sign in with an approved account to review a package." }, { status: 401 });
  const { id, pkgId } = await params;
  const pkg = await prisma.gapPackage.findFirst({ where: { id: pkgId, gapId: id } });
  if (!pkg) return NextResponse.json({ error: "Package not found" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const edits = parseEdits(pkg.reviewedContent);
  const reviews = parseReviews(pkg.sectionReviews);
  const data: Record<string, unknown> = {};
  let action = "package.review";
  const now = new Date();

  if (typeof body.status === "string") {
    if (!PACKAGE_STATUSES.includes(body.status as PackageStatus)) return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    if (body.status === "approved" && !isAdmin(user)) return NextResponse.json({ error: "Only an admin can approve a package." }, { status: 403 });
    data.status = body.status;
    action = "package.status";
  } else if (typeof body.section === "string") {
    const key = body.section as DraftKey;
    if (!sectionDef(key)) return NextResponse.json({ error: "Unknown section" }, { status: 400 });
    if ("value" in body) {
      if (body.value === null) delete edits[key];
      else if (validateSectionValue(key, body.value)) (edits as Record<string, unknown>)[key] = body.value;
      else return NextResponse.json({ error: "Value does not match the section's shape" }, { status: 400 });
      data.reviewedContent = Object.keys(edits).length ? JSON.stringify(edits) : null;
      action = body.value === null ? "package.revert" : "package.edit";
    }
    if (typeof body.state === "string") {
      if (!["pending", "accepted", "needsWork"].includes(body.state)) return NextResponse.json({ error: "Invalid state" }, { status: 400 });
      reviews[key] = { state: body.state as "pending" | "accepted" | "needsWork", note: typeof body.note === "string" ? body.note.slice(0, 2000) : reviews[key]?.note ?? "", updatedAt: now.toISOString(), userId: user.id };
      data.sectionReviews = JSON.stringify(reviews);
      action = "package.verdict";
    } else if (typeof body.note === "string") {
      reviews[key] = { state: reviews[key]?.state ?? "pending", note: body.note.slice(0, 2000), updatedAt: now.toISOString(), userId: user.id };
      data.sectionReviews = JSON.stringify(reviews);
      action = "package.note";
    }
    if (pkg.status === "draft") data.status = "under_review";
  } else {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  data.reviewedAt = now;
  data.reviewedByUserId = user.id;
  const updated = await prisma.gapPackage.update({ where: { id: pkgId }, data });
  await logAudit(user.id, action, id, { packageId: pkgId, section: body.section, state: body.state, status: body.status });
  return NextResponse.json({ package: serializePackage(updated) });
}
