import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUserFromRequest, isAdmin } from "@/lib/auth";

export const runtime = "nodejs";

// GET /api/admin/account-requests — list all accounts (admin only), most
// recent first. The UI splits this into "pending" vs. everyone else.
export async function GET(req: NextRequest) {
  const user = await getSessionUserFromRequest(req);
  if (!isAdmin(user)) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, organization: true, role: true, status: true, createdAt: true },
  });
  return NextResponse.json({ users });
}
