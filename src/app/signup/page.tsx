"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const inputClass =
  "block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ emailNotice?: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords don't match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, organization, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data?.error || "Sign-up failed. Please check the form and try again.");
        return;
      }

      if (data.user) {
        // Admin-email accounts self-approve and are signed in immediately.
        router.push("/");
        router.refresh();
        return;
      }

      setPending({ emailNotice: data.emailNotice });
    } catch {
      setError("Network error — please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (pending) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-300">
          ⏳
        </div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Request submitted</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">
          Your account request is pending approval. You&apos;ll be able to sign
          in once an admin approves it.
        </p>
        {pending.emailNotice && (
          <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300">
            {pending.emailNotice}
          </p>
        )}
        <Link href="/" className="mt-6 inline-block text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400">
          ← Back to home
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Request an account</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        An account is required to submit a use case or generate an SDO technical
        contribution package. Requests are reviewed by an admin before you can sign in.
      </p>

      {error && (
        <div className="mt-4 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-900 dark:text-white">Name</label>
          <input className={`${inputClass} mt-1.5`} value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 dark:text-white">Email</label>
          <input
            type="email"
            className={`${inputClass} mt-1.5`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 dark:text-white">Organization (optional)</label>
          <input
            className={`${inputClass} mt-1.5`}
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 dark:text-white">Password</label>
          <input
            type="password"
            className={`${inputClass} mt-1.5`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 dark:text-white">Confirm password</label>
          <input
            type="password"
            className={`${inputClass} mt-1.5`}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={8}
            required
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {submitting ? "Submitting…" : "Request account"}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400">
        Already have an account? <Link href="/login" className="font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400">Sign in</Link>
      </p>
    </div>
  );
}
