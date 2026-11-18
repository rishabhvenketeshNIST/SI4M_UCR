"use client";

import { useCallback, useEffect, useState } from "react";

type AccountUser = {
  id: string;
  name: string;
  email: string;
  organization: string | null;
  role: string;
  status: "pending" | "approved" | "denied";
  createdAt: string;
};

export default function AccountRequestsPanel() {
  const [users, setUsers] = useState<AccountUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingOn, setActingOn] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/account-requests");
      const data = await res.json();
      setUsers(data.users ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function act(id: string, action: "approve" | "deny") {
    setActingOn(id);
    try {
      await fetch(`/api/admin/account-requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      await load();
    } finally {
      setActingOn(null);
    }
  }

  if (loading) return <p className="text-sm text-slate-500 dark:text-slate-400">Loading…</p>;

  const pending = users.filter((u) => u.status === "pending");
  const decided = users.filter((u) => u.status !== "pending");

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Pending ({pending.length})
        </h2>
        {pending.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">No pending requests.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {pending.map((u) => (
              <li
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{u.name}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {u.email}
                    {u.organization ? ` · ${u.organization}` : ""}
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500">
                    Requested {new Date(u.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => act(u.id, "approve")}
                    disabled={actingOn === u.id}
                    className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => act(u.id, "deny")}
                    disabled={actingOn === u.id}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Deny
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          All accounts
        </h2>
        <ul className="mt-3 space-y-1">
          {decided.map((u) => (
            <li
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-900"
            >
              <span className="text-slate-700 dark:text-slate-200">
                {u.name} <span className="text-slate-400 dark:text-slate-500">({u.email})</span>
                {u.role === "admin" && (
                  <span className="ml-2 rounded-full bg-purple-50 px-2 py-0.5 text-xs text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                    admin
                  </span>
                )}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  u.status === "approved"
                    ? "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300"
                    : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
                }`}
              >
                {u.status}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
