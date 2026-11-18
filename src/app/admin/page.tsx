import Link from "next/link";
import { getSessionUser, isAdmin } from "@/lib/auth";
import AccountRequestsPanel from "./AccountRequestsPanel";
import UseCaseReviewPanel from "./UseCaseReviewPanel";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getSessionUser();

  if (!isAdmin(user)) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Admin access required</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          {user ? "Your account doesn't have admin access." : "Sign in with an admin account to review submissions and account requests."}
        </p>
        <Link href={user ? "/" : "/login"} className="mt-6 inline-block text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400">
          {user ? "← Back to home" : "Sign in →"}
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Admin</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        Approve use cases before they go public, review changes to published ones, and manage account requests.
      </p>

      <section className="mt-10">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Use case approvals</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          New submissions and proposed changes to published use cases, oldest first. Approving publishes (or applies the
          change); requesting changes sends it back to the submitter with your note.
        </p>
        <div className="mt-4">
          <UseCaseReviewPanel />
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Account requests</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Only approved accounts can submit use cases or generate SDO contribution packages.
        </p>
        <div className="mt-4">
          <AccountRequestsPanel />
        </div>
      </section>
    </div>
  );
}
