import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { signUpSchema } from "@/lib/authValidation";
import { createSession, getAdminEmail, hashPassword, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth";
import { sendAccountRequestEmail } from "@/lib/email";

export const runtime = "nodejs";

// POST /api/auth/signup — request an account. New accounts start "pending"
// and can't sign in until an admin approves them from /admin, except the
// account matching ADMIN_EMAIL, which self-approves (bootstraps the first
// admin without a chicken-and-egg approval step).
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = signUpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.flatten() }, { status: 400 });
  }
  const { name, email, organization, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "An account with that email already exists." }, { status: 409 });
  }

  const adminEmail = getAdminEmail();
  const isAdminEmail = adminEmail !== "" && email === adminEmail;
  const passwordHash = await hashPassword(password);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      organization: organization || null,
      passwordHash,
      role: isAdminEmail ? "admin" : "user",
      status: isAdminEmail ? "approved" : "pending",
      approvedAt: isAdminEmail ? new Date() : null,
    },
  });

  let emailResult: { sent: boolean; reason?: string } | null = null;
  if (!isAdminEmail) {
    emailResult = await sendAccountRequestEmail({ name, email, organization });
  }

  // The admin's own account is usable immediately — sign them in. Everyone
  // else waits for approval, so no session yet.
  if (isAdminEmail) {
    const { token, expiresAt } = await createSession(user.id);
    const res = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status } }, { status: 201 });
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
    return res;
  }

  return NextResponse.json(
    {
      status: "pending",
      message: "Your account request has been submitted and is pending approval.",
      emailNotice: emailResult?.sent === false ? emailResult.reason : undefined,
    },
    { status: 201 }
  );
}
