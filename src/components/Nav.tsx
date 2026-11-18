"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const PUBLIC_LINKS = [
  { href: "/", label: "Home" },
  { href: "/browse", label: "Browse & Search" },
  { href: "/submit", label: "Submit a Use Case" },
];

const SDO_LINKS = [{ href: "/sdo/overview", label: "SDO Intelligence", match: "/sdo" }];

export type NavUser = { name: string; email: string; role: string; approved: boolean } | null;

function NavLink({ href, label, active, badge }: { href: string; label: string; active: boolean; badge?: number }) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
        active
          ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
      }`}
    >
      {label}
      {!!badge && (
        <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white" title={`${badge} waiting for review`}>
          {badge}
        </span>
      )}
    </Link>
  );
}

export default function Nav({ user, pendingReviews = 0 }: { user: NavUser; pendingReviews?: number }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <header className="border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80 sticky top-0 z-10">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-sm text-white">AI</span>
          <span>AI4M Use Case Repository</span>
        </Link>

        <div className="flex flex-wrap items-center gap-3">
          <nav className="flex flex-wrap items-center gap-1">
            {PUBLIC_LINKS.map((l) => (
              <NavLink key={l.href} href={l.href} label={l.label} active={pathname === l.href} />
            ))}
            {user?.approved && (
              <NavLink href="/my-use-cases" label="My Use Cases" active={pathname.startsWith("/my-use-cases")} />
            )}
            <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />
            {SDO_LINKS.map((l) => (
              <NavLink key={l.href} href={l.href} label={l.label} active={pathname.startsWith(l.match)} />
            ))}
            {user?.role === "admin" && (
              <NavLink href="/admin" label="Admin" active={pathname.startsWith("/admin")} badge={pendingReviews} />
            )}
          </nav>

          <span className="h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden />

          {user ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-600 dark:text-slate-300" title={user.email}>
                {user.name}
              </span>
              <button
                onClick={handleSignOut}
                className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                Sign in
              </Link>
              <Link href="/signup" className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700">
                Request an account
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
