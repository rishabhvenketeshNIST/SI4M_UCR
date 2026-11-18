"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Section, btnPrimary, btnSecondary } from "@/components/sdo/Widgets";

type GapInput = {
  id: string;
  title: string;
  description: string;
  status: string;
  reviewNote: string | null;
  priorityOverride: number | null;
  overrideJustification: string | null;
  decidedTimeframe: string | null;
  decisionNote: string | null;
  mergedIntoId: string | null;
};

const inputCls = "mt-1 block w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900";

// Admin-only review controls. Each save is one PATCH and one audit event.
export default function GapReviewPanel({ gap, others, computedScore }: { gap: GapInput; others: { id: string; title: string }[]; computedScore: number }) {
  const router = useRouter();
  const [title, setTitle] = useState(gap.title);
  const [description, setDescription] = useState(gap.description);
  const [status, setStatus] = useState(gap.status);
  const [reviewNote, setReviewNote] = useState(gap.reviewNote ?? "");
  const [mergedIntoId, setMergedIntoId] = useState(gap.mergedIntoId ?? "");
  const [override, setOverride] = useState(gap.priorityOverride?.toString() ?? "");
  const [justification, setJustification] = useState(gap.overrideJustification ?? "");
  const [timeframe, setTimeframe] = useState(gap.decidedTimeframe ?? "");
  const [decisionNote, setDecisionNote] = useState(gap.decisionNote ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function patch(label: string, body: Record<string, unknown>) {
    setBusy(label);
    setMsg(null);
    try {
      const res = await fetch(`/api/sdo/gaps/${gap.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Save failed");
      setMsg(`${label} saved.`);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Section title="Review (admin)" intro="Every change here is recorded in the audit log with your account.">
      {msg && <p className="mb-3 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">{msg}</p>}

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          patch("Wording", { title, description });
        }}
      >
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} maxLength={300} />
        </label>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Gap statement
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} rows={4} maxLength={4000} />
        </label>
        <button type="submit" disabled={!!busy} className={btnSecondary}>
          {busy === "Wording" ? "Saving…" : "Save wording"}
        </button>
      </form>

      <hr className="my-4 border-slate-100 dark:border-slate-800" />

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          patch("Review decision", { status, reviewNote, mergedIntoId: status === "merged" ? mergedIntoId || null : undefined });
        }}
      >
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
            <option value="candidate">candidate — not yet reviewed</option>
            <option value="reviewed">reviewed — wording and evidence confirmed</option>
            <option value="approved">approved — accepted for roadmap and contributions</option>
            <option value="merged">merged — duplicate of another gap</option>
            <option value="dismissed">dismissed — not a standards gap / unsupported</option>
          </select>
        </label>
        {status === "merged" && (
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            Merged into
            <select value={mergedIntoId} onChange={(e) => setMergedIntoId(e.target.value)} className={inputCls} required>
              <option value="">Choose a gap…</option>
              {others.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Review note
          <textarea value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} className={inputCls} rows={2} maxLength={2000} placeholder="Why this decision; what the evidence does or does not show" />
        </label>
        <button type="submit" disabled={!!busy} className={btnPrimary}>
          {busy === "Review decision" ? "Saving…" : "Save review decision"}
        </button>
      </form>

      <hr className="my-4 border-slate-100 dark:border-slate-800" />

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          patch("Priority override", override === "" ? { priorityOverride: null } : { priorityOverride: Number(override), overrideJustification: justification });
        }}
      >
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Manual priority (0–100; blank = use computed {computedScore})
          <input type="number" min={0} max={100} value={override} onChange={(e) => setOverride(e.target.value)} className={inputCls} />
        </label>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Justification (required for an override)
          <textarea value={justification} onChange={(e) => setJustification(e.target.value)} className={inputCls} rows={2} maxLength={2000} required={override !== ""} />
        </label>
        <button type="submit" disabled={!!busy} className={btnSecondary}>
          {busy === "Priority override" ? "Saving…" : override === "" ? "Clear override" : "Save override"}
        </button>
      </form>

      <hr className="my-4 border-slate-100 dark:border-slate-800" />

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          patch("Roadmap decision", { decidedTimeframe: timeframe || null, decisionNote });
        }}
      >
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Roadmap timeframe (overrides submitter votes)
          <select value={timeframe} onChange={(e) => setTimeframe(e.target.value)} className={inputCls}>
            <option value="">Not decided — use submitter votes</option>
            <option value="near">Near-term (0–2 yr)</option>
            <option value="mid">Mid-term (2–5 yr)</option>
            <option value="long">Long-term (5+ yr)</option>
          </select>
        </label>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Decision note
          <textarea value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} className={inputCls} rows={2} maxLength={2000} />
        </label>
        <button type="submit" disabled={!!busy} className={btnSecondary}>
          {busy === "Roadmap decision" ? "Saving…" : "Save roadmap decision"}
        </button>
      </form>
    </Section>
  );
}
