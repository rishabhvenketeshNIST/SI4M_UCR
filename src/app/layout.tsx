import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Nav from "@/components/Nav";
import { getSessionUser, isAdmin, isApprovedUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI4M Use Case Repository",
  description:
    "A repository of AI-in-manufacturing use cases, with semantic and structured search, and SDO-facing standards gap analysis.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = await getSessionUser();

  // Admins get a count of items waiting for review on the nav link.
  let pendingReviews = 0;
  if (isAdmin(user)) {
    const [submissions, revisions] = await Promise.all([
      prisma.useCase.count({ where: { status: "pending" } }),
      prisma.useCaseRevision.count({ where: { status: "pending" } }),
    ]);
    pendingReviews = submissions + revisions;
  }

  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Nav
          user={user ? { name: user.name, email: user.email, role: user.role, approved: isApprovedUser(user) } : null}
          pendingReviews={pendingReviews}
        />
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}
