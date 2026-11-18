"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function ReviewActions({ kind, id, editHref }: { kind: "submission" | "revision"; id: string; editHref?: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(action: "approve" | "reject") {
    if (action === "reject" && !note.trim()) {
      setShowNote(true);
      setError("Add a note so the submitter knows what to change.");
      return;
    }
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/admin/reviews/${kind}/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "That didn't work. Please try again.");
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => decide("approve")}
          disabled={!!busy}
          className="rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
        >
          {busy === "approve" ? "Approving…" : kind === "submission" ? "Approve & publish" : "Approve changes"}
        </button>
        <button
          onClick={() => (showNote ? decide("reject") : setShowNote(true))}
          disabled={!!busy}
          className="rounded-md border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950"
        >
          {busy === "reject" ? "Sending…" : kind === "submission" ? "Request changes" : "Reject changes"}
        </button>
        {editHref && (
          <Link
            href={editHref}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Edit before approving
          </Link>
        )}
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {kind === "submission"
            ? "Approving publishes it immediately. Requesting changes returns it to the submitter as a draft with your note."
            : "Approving applies the changes to the published use case. Rejecting leaves it unchanged and shows the submitter your note."}
        </span>
      </div>

      {showNote && (
        <div className="mt-3">
          <label className="block text-sm font-medium text-slate-900 dark:text-white">
            Note to the submitter {kind === "submission" ? "(required to request changes)" : "(required to reject; optional on approval)"}
          </label>
          <textarea
            className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900"
            rows={3}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What should change, or why it can't be published as is."
          />
        </div>
      )}

      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
