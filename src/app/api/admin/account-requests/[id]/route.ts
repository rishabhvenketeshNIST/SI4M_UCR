import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserFromRequest, isAdmin } from "@/lib/auth";

export const runtime = "nodejs";

// PATCH /api/admin/account-requests/[id] — approve or deny an account
// request. Body: { action: "approve" | "deny" }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getSessionUserFromRequest(req);
  if (!isAdmin(admin)) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  const { id } = await params;
  const body = await req.json().catch(() => null);
  const action = body?.action;
  if (action !== "approve" && action !== "deny") {
    return NextResponse.json({ error: "action must be 'approve' or 'deny'." }, { status: 400 });
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return NextResponse.json({ error: "User not found." }, { status: 404 });

  const updated = await prisma.user.update({
    where: { id },
    data: {
      status: action === "approve" ? "approved" : "denied",
      approvedAt: action === "approve" ? new Date() : null,
    },
  });

  return NextResponse.json({
    user: { id: updated.id, name: updated.name, email: updated.email, status: updated.status },
  });
}
