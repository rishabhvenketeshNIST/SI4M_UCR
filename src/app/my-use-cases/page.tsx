import Link from "next/link";
import { getSessionUser, isApprovedUser } from "@/lib/auth";
import MyUseCasesList from "./MyUseCasesList";

export const dynamic = "force-dynamic";

export default async function MyUseCasesPage() {
  const user = await getSessionUser();

  if (!isApprovedUser(user)) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Sign in to see your use cases</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          Drafts, submissions awaiting approval and your published use cases are listed here once you&rsquo;re signed in.
        </p>
        <Link href="/login" className="mt-6 inline-block text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400">
          Sign in →
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">My use cases</h1>
          <p className="mt-2 text-slate-600 dark:text-slate-300">
            Everything you&rsquo;ve started or submitted. Drafts are private; submissions wait for admin approval; published
            use cases can still be edited — the changes go live after approval.
          </p>
        </div>
        <Link href="/submit" className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
          + New use case
        </Link>
      </div>
      <div className="mt-8">
        <MyUseCasesList />
      </div>
    </div>
  );
}
