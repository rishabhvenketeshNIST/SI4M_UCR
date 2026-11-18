import Link from "next/link";
import { getSessionUser, isApprovedUser } from "@/lib/auth";
import UseCaseForm from "@/components/UseCaseForm";

export const dynamic = "force-dynamic";

export default async function SubmitPage() {
  const user = await getSessionUser();
  const approved: boolean = isApprovedUser(user);

  if (!approved) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Sign in to submit a use case</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          {user?.status === "pending"
            ? "Your account request is still pending approval — you'll be able to submit once it's approved."
            : "An approved account is required to submit a use case, so submissions are attributed to a real person."}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          {!user && (
            <>
              <Link href="/login" className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                Sign in
              </Link>
              <Link
                href="/signup"
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800"
              >
                Request an account
              </Link>
            </>
          )}
        </div>
      </div>
    );
  }

  if (!user) return null; // unreachable — `approved` is only true when `user` is set

  return <UseCaseForm mode="create" submitterLabel={`Submitting as ${user.name}`} />;
}
