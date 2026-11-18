"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { WorkflowSummary, WorkflowTone } from "@/lib/useCaseWorkflow";

const TONE: Record<WorkflowTone, string> = {
  gray: "border-slate-300 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100",
  amber: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100",
  green: "border-green-300 bg-green-50 text-green-900 dark:border-green-800 dark:bg-green-950 dark:text-green-100",
  red: "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100",
};

const BADGE: Record<WorkflowTone, string> = {
  gray: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100",
  amber: "bg-amber-200 text-amber-900 dark:bg-amber-800 dark:text-amber-100",
  green: "bg-green-200 text-green-900 dark:bg-green-800 dark:text-green-100",
  red: "bg-red-200 text-red-900 dark:bg-red-800 dark:text-red-100",
};

export function WorkflowBadge({ workflow }: { workflow: Pick<WorkflowSummary, "label" | "tone"> }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE[workflow.tone]}`}>
      {workflow.label}
    </span>
  );
}

/**
 * The owner's view of where a use case is in the approval workflow, plus
 * the actions that make sense right now (submit, withdraw, discard changes).
 * Shown on the detail page and the edit page; the list on /my-use-cases
 * uses the same actions through its own layout.
 */
export default function WorkflowBanner({
  workflow,
  useCaseId,
  compact,
  onChanged,
}: {
  workflow: WorkflowSummary;
  useCaseId: string;
  compact?: boolean;
  onChanged?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function call(label: string, path: string, method: string) {
    setBusy(label);
    setError(null);
    try {
      const res = await fetch(path, { method });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "That didn't work. Please try again.");
        return;
      }
      onChanged?.();
      router.refresh();
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(null);
    }
  }

  const withdrawLabel = workflow.status === "pending" ? "Withdraw to draft" : "Withdraw changes";
  const canDiscard = workflow.status === "published" && (workflow.revisionStatus === "draft" || workflow.revisionStatus === "pending");

  return (
    <div className={`rounded-lg border px-4 py-3 ${TONE[workflow.tone]}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <WorkflowBadge workflow={workflow} />
          {!compact && <span className="text-sm">{workflow.detail}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {workflow.canWithdraw && (
            <button
              type="button"
              onClick={() => call("withdraw", `/api/use-cases/${useCaseId}/withdraw`, "POST")}
              disabled={!!busy}
              className="rounded-md border border-current/30 px-3 py-1 text-xs font-semibold hover:bg-white/40 disabled:opacity-60 dark:hover:bg-black/20"
            >
              {busy === "withdraw" ? "Withdrawing…" : withdrawLabel}
            </button>
          )}
          {canDiscard && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Discard your unapproved changes? The published version stays as it is.")) {
                  call("discard", `/api/use-cases/${useCaseId}/revision`, "DELETE");
                }
              }}
              disabled={!!busy}
              className="rounded-md border border-current/30 px-3 py-1 text-xs font-semibold hover:bg-white/40 disabled:opacity-60 dark:hover:bg-black/20"
            >
              {busy === "discard" ? "Discarding…" : "Discard changes"}
            </button>
          )}
        </div>
      </div>
      {workflow.note && (
        <div className="mt-2 rounded-md bg-white/60 px-3 py-2 text-sm dark:bg-black/20">
          <span className="font-semibold">Reviewer&rsquo;s note:</span> <span className="whitespace-pre-wrap">{workflow.note}</span>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
    </div>
  );
}
