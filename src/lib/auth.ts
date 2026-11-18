// Minimal hand-rolled auth: bcrypt-hashed passwords, opaque session tokens
// stored in the DB (a Session row per login, not a signed JWT) and handed
// to the browser as an httpOnly cookie. Simple to reason about and revoke
// (delete the row) — appropriate for a local prototype; swap for a real
// auth provider before this is exposed beyond a trusted network.
//
// New accounts start "pending" and can't sign in until an admin approves
// them from /admin — except the account matching ADMIN_EMAIL, which
// self-approves as the bootstrap admin (see signUp() below).

import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import type { User } from "@prisma/client";

export const SESSION_COOKIE = "ucr_session";
const SESSION_DAYS = 30;

/** The account that signs up with this email becomes the administrator.
 *  Empty when ADMIN_EMAIL is unset: then no account can self-approve. */
export function getAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({ data: { token, userId, expiresAt } });
  return { token, expiresAt };
}

export async function destroySession(token: string): Promise<void> {
  await prisma.session.deleteMany({ where: { token } });
}

async function userFromToken(token: string | undefined): Promise<User | null> {
  if (!token) return null;
  const session = await prisma.session.findUnique({ where: { token }, include: { user: true } });
  if (!session || session.expiresAt < new Date()) return null;
  return session.user;
}

/** For Server Components / Server Actions — reads the cookie via next/headers. */
export async function getSessionUser(): Promise<User | null> {
  const store = await cookies();
  return userFromToken(store.get(SESSION_COOKIE)?.value);
}

/** For Route Handlers — reads the cookie off the incoming NextRequest. */
export async function getSessionUserFromRequest(req: NextRequest): Promise<User | null> {
  return userFromToken(req.cookies.get(SESSION_COOKIE)?.value);
}

export function isApprovedUser(user: User | null): user is User {
  return !!user && user.status === "approved";
}

export function isAdmin(user: User | null): user is User {
  return !!user && user.status === "approved" && user.role === "admin";
}

export const sessionCookieOptions = (expiresAt: Date) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  // NOT tied to NODE_ENV: `next start` sets NODE_ENV=production regardless
  // of whether the connection is actually HTTPS, and this app is served
  // over plain HTTP (localhost and the LAN IP, no TLS anywhere). A `Secure`
  // cookie is silently dropped by browsers over HTTP — that dropped the
  // session on every request, which is why login didn't survive a tab
  // change on the :3001 production server. Opt in explicitly once this is
  // ever put behind HTTPS/a reverse proxy.
  secure: process.env.COOKIE_SECURE === "true",
  path: "/",
  expires: expiresAt,
});
