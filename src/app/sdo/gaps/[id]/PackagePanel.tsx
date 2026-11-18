"use client";

import Link from "next/link";
import { useState } from "react";
import type { DraftSections, Quote } from "@/lib/contributions";
import { DRAFT_SECTIONS, PACKAGE_STATUS_LABELS, effectiveDraft, reviewSummary, sectionProvenance, type DraftKey, type PackageStatus, type ReviewState, type SectionDef } from "@/lib/packageReview";
import type { SerializedPackage } from "@/app/api/sdo/gaps/[id]/package/serialize";
import { Pill, Provenance, Section, btnPrimary, btnSecondary } from "@/components/sdo/Widgets";

type Pkg = SerializedPackage;

const inputCls = "block w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900";

function Quotes({ list }: { list: Quote[] }) {
  if (!list.length) return <p className="text-xs text-slate-400">Nothing reported.</p>;
  return (
    <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
      {list.map((q, i) => (
        <li key={i}>
          <Link href={`/use-cases/${q.useCaseId}`} className="mr-1 text-xs font-medium text-blue-600 dark:text-blue-400" title={q.title}>
            {q.ref}
          </Link>
          “{q.text}”
        </li>
      ))}
    </ul>
  );
}

function Evidence({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-slate-100 p-3 dark:border-slate-800">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</h4>
        <Provenance kind="submitter" />
      </div>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

/** Read-only rendering of one drafted section's value. */
function SectionValue({ def, value }: { def: SectionDef; value: unknown }) {
  if (def.kind === "text") return <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">{String(value ?? "") || <em>empty</em>}</p>;
  const items = (value as unknown[]) ?? [];
  if (!items.length) return <p className="text-sm text-slate-400">None.</p>;
  if (def.kind === "list")
    return (
      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-200">
        {(items as string[]).map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    );
  const fields = (def.fields ?? []).filter((f) => f !== "refs");
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-200">
      {(items as Record<string, unknown>[]).map((it, i) => (
        <li key={i}>
          <strong>{String(it[fields[0]] ?? "")}</strong>
          {fields.slice(1).map((f) => (
            <span key={f}>: {String(it[f] ?? "")}</span>
          ))}
          {Array.isArray(it.refs) && it.refs.length > 0 && <span className="ml-1 text-xs text-slate-500">(refs {(it.refs as string[]).join(", ")})</span>}
        </li>
      ))}
    </ul>
  );
}

/** Inline editor for one drafted section, typed by its kind. */
function SectionEditor({ def, value, onChange }: { def: SectionDef; value: unknown; onChange: (v: unknown) => void }) {
  if (def.kind === "text") return <textarea className={inputCls} rows={6} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
  if (def.kind === "list")
    return (
      <>
        <textarea className={inputCls} rows={5} value={((value as string[]) ?? []).join("\n")} onChange={(e) => onChange(e.target.value.split("\n").map((x) => x.trim()).filter(Boolean))} />
        <p className="mt-1 text-xs text-slate-400">One item per line.</p>
      </>
    );
  const items = ((value as Record<string, unknown>[]) ?? []).map((it) => ({ ...it }));
  const fields = def.fields ?? [];
  const update = (i: number, f: string, v: string) => {
    const next = items.map((it, j) => (j === i ? { ...it, [f]: f === "refs" ? v.split(",").map((x) => x.trim()).filter(Boolean) : v } : it));
    onChange(next);
  };
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="rounded-md border border-slate-200 p-2 dark:border-slate-700">
          {fields.map((f) => (
            <label key={f} className="mb-1 block text-xs text-slate-500">
              {f === "refs" ? "refs (comma-separated, e.g. UC-1, UC-4)" : f}
              {f === "refs" ? (
                <input className={inputCls} value={((it.refs as string[]) ?? []).join(", ")} onChange={(e) => update(i, f, e.target.value)} />
              ) : (
                <textarea className={inputCls} rows={2} value={String(it[f] ?? "")} onChange={(e) => update(i, f, e.target.value)} />
              )}
            </label>
          ))}
          <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => onChange(items.filter((_, j) => j !== i))}>
            Remove item
          </button>
        </div>
      ))}
      <button type="button" className={btnSecondary} onClick={() => onChange([...items, Object.fromEntries(fields.map((f) => [f, f === "refs" ? [] : ""]))])}>
        Add item
      </button>
    </div>
  );
}

const PROV_LABEL: Record<ReturnType<typeof sectionProvenance>, { label: string; cls: string }> = {
  ai: { label: "AI-drafted · not reviewed", cls: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200" },
  edited: { label: "Reviewer-edited", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200" },
  reviewed: { label: "Accepted as drafted", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200" },
  needsWork: { label: "Needs work", cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" },
};

function DraftSection({ def, pkg, canReview, onPatch, busy }: { def: SectionDef; pkg: Pkg; canReview: boolean; onPatch: (body: Record<string, unknown>) => Promise<void>; busy: boolean }) {
  const eff = effectiveDraft(pkg.content.draft, pkg.edits);
  const value = eff ? eff[def.key] : undefined;
  const original = pkg.content.draft ? pkg.content.draft[def.key] : undefined;
  const review = pkg.reviews[def.key];
  const prov = sectionProvenance(def.key, pkg.reviews, pkg.edits);
  const [editing, setEditing] = useState(false);
  const [draftValue, setDraftValue] = useState<unknown>(value);
  const [note, setNote] = useState(review?.note ?? "");
  const [showOriginal, setShowOriginal] = useState(false);
  const edited = def.key in pkg.edits;

  async function verdict(state: ReviewState) {
    await onPatch({ section: def.key, state, note });
  }

  return (
    <div className={`rounded-md border p-3 ${prov === "needsWork" ? "border-amber-200 bg-amber-50/40 dark:border-amber-900/40 dark:bg-amber-950/20" : prov === "ai" ? "border-violet-100 bg-violet-50/40 dark:border-violet-900/40 dark:bg-violet-950/20" : "border-emerald-100 bg-emerald-50/30 dark:border-emerald-900/40 dark:bg-emerald-950/20"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{def.label}</h4>
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${PROV_LABEL[prov].cls}`} title={review?.updatedAt ? `Last reviewed ${new Date(review.updatedAt).toLocaleString()}` : undefined}>
          {PROV_LABEL[prov].label}
        </span>
      </div>

      <div className="mt-2">
        {editing ? (
          <>
            <SectionEditor def={def} value={draftValue} onChange={setDraftValue} />
            <div className="mt-2 flex gap-2">
              <button type="button" className={btnPrimary} disabled={busy} onClick={async () => { await onPatch({ section: def.key, value: draftValue }); setEditing(false); }}>
                Save edit
              </button>
              <button type="button" className={btnSecondary} onClick={() => { setDraftValue(value); setEditing(false); }}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <SectionValue def={def} value={value} />
        )}
        {edited && !editing && (
          <div className="mt-1.5 text-xs">
            <button type="button" className="text-slate-500 hover:underline" onClick={() => setShowOriginal((o) => !o)}>
              {showOriginal ? "Hide" : "Show"} the model&apos;s original text
            </button>
            {showOriginal && (
              <div className="mt-1 rounded border border-dashed border-slate-300 p-2 dark:border-slate-700">
                <SectionValue def={def} value={original} />
              </div>
            )}
          </div>
        )}
      </div>

      {review?.note && !canReview && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">Reviewer note: {review.note}</p>}

      {canReview && !editing && (
        <div className="mt-3 border-t border-slate-200/60 pt-2 dark:border-slate-700/60">
          <textarea className={inputCls} rows={2} placeholder="Feedback for this section (what is wrong, what evidence to use, what to add). Sent to the model on “Regenerate with feedback”." value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className={`${btnSecondary} ${review?.state === "accepted" ? "ring-2 ring-emerald-500" : ""}`} disabled={busy} onClick={() => verdict("accepted")}>
              Accept
            </button>
            <button type="button" className={`${btnSecondary} ${review?.state === "needsWork" ? "ring-2 ring-amber-500" : ""}`} disabled={busy} onClick={() => verdict("needsWork")}>
              Needs work
            </button>
            {review && review.state !== "pending" && (
              <button type="button" className={btnSecondary} disabled={busy} onClick={() => verdict("pending")}>
                Clear verdict
              </button>
            )}
            {note !== (review?.note ?? "") && (
              <button type="button" className={btnSecondary} disabled={busy} onClick={() => onPatch({ section: def.key, note })}>
                Save note
              </button>
            )}
            <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />
            <button type="button" className={btnSecondary} disabled={busy} onClick={() => { setDraftValue(value); setEditing(true); }}>
              Edit text
            </button>
            {edited && (
              <button type="button" className={btnSecondary} disabled={busy} onClick={() => onPatch({ section: def.key, value: null })}>
                Revert to model text
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Technical contribution package: deterministic evidence sections plus
// LLM-drafted sections that reviewers edit, judge and annotate in place.
export default function PackagePanel({ gapId, canGenerate, admin, initial }: { gapId: string; canGenerate: boolean; admin: boolean; initial: Pkg | null }) {
  const [pkg, setPkg] = useState<Pkg | null>(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(!!initial);

  async function generate(fromPackageId?: string) {
    setBusy(fromPackageId ? "regen" : "gen");
    setErr(null);
    try {
      const res = await fetch(`/api/sdo/gaps/${gapId}/package`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fromPackageId ? { fromPackageId } : {}) });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Generation failed");
      setPkg(data.package);
      setOpen(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setBusy(null);
    }
  }

  async function patch(body: Record<string, unknown>) {
    if (!pkg) return;
    setBusy("patch");
    setErr(null);
    try {
      const res = await fetch(`/api/sdo/gaps/${gapId}/package/${pkg.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Save failed");
      setPkg(data.package);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(null);
    }
  }

  const c = pkg?.content;
  const sum = pkg ? reviewSummary(pkg.reviews, pkg.edits) : null;
  const canReview = canGenerate && !!pkg && !!c?.draft;

  return (
    <Section
      title="Technical contribution package"
      intro="A committee-ready evidence package. Counts and quotations are computed from the supporting use cases. Narrative, requirements, metrics and test methods are drafted by the language model from that evidence and must be reviewed: edit any section in place, accept it or mark it as needing work with a note, then regenerate with that feedback. The model's original text is always kept."
      aside={
        <div className="flex flex-wrap gap-2">
          {pkg && (
            <>
              <a href={`/api/sdo/export/package?id=${gapId}`} download className={btnSecondary}>
                Export Markdown
              </a>
              <button type="button" onClick={() => setOpen((o) => !o)} className={btnSecondary}>
                {open ? "Collapse" : "Expand"}
              </button>
            </>
          )}
          {canGenerate ? (
            <>
              {pkg && c?.draft && (
                <button type="button" onClick={() => generate(pkg.id)} disabled={!!busy} className={btnPrimary} title="Send your verdicts and notes to the model; accepted sections are kept unchanged">
                  {busy === "regen" ? "Regenerating…" : "Regenerate with feedback"}
                </button>
              )}
              <button type="button" onClick={() => generate()} disabled={!!busy} className={pkg ? btnSecondary : btnPrimary}>
                {busy === "gen" ? "Generating…" : pkg ? "Regenerate from scratch" : "Generate package"}
              </button>
            </>
          ) : (
            <Link href="/login" className={btnSecondary}>
              Sign in to generate or review
            </Link>
          )}
        </div>
      }
    >
      {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">{err}</p>}
      {!pkg && <p className="text-sm text-slate-500 dark:text-slate-400">No package generated yet.</p>}
      {pkg && c && sum && (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Generated {new Date(pkg.createdAt).toLocaleString()} · draft sections by {pkg.provider} / {pkg.model} · prompt {pkg.promptVersion}
              {pkg.revisionOfId && <span title={pkg.revisionOfId}> · revised with reviewer feedback</span>}
            </span>
            <span className="flex items-center gap-1.5">
              <Pill tone={pkg.status === "approved" ? "green" : pkg.status === "under_review" ? "blue" : "slate"}>{PACKAGE_STATUS_LABELS[pkg.status]}</Pill>
              <span>
                {sum.accepted} accepted · {sum.needsWork} needs work · {sum.pending} pending{sum.edited ? ` · ${sum.edited} edited` : ""}
              </span>
            </span>
            {canReview && (
              <label className="flex items-center gap-1.5">
                Package status
                <select
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                  value={pkg.status}
                  disabled={!!busy}
                  onChange={(e) => patch({ status: e.target.value as PackageStatus })}
                >
                  <option value="draft">Draft</option>
                  <option value="under_review">Under review</option>
                  <option value="approved" disabled={!admin}>
                    Approved{admin ? "" : " (admin only)"}
                  </option>
                </select>
              </label>
            )}
            {c.draftError && <span className="text-amber-700 dark:text-amber-300">Draft sections unavailable: {c.draftError}</span>}
          </div>

          {open && (
            <div className="mt-4 space-y-3">
              {DRAFT_SECTIONS.slice(0, 4).map((def) => c.draft && <DraftSection key={def.key} def={def} pkg={pkg} canReview={canReview} onPatch={patch} busy={!!busy} />)}
              <div className="grid gap-3 sm:grid-cols-3">
                <Evidence title="Affected industries">
                  <ul className="text-sm">{c.evidence.affectedIndustries.map((x) => <li key={x.label}>{x.label} ({x.count})</li>)}</ul>
                </Evidence>
                <Evidence title="Manufacturing functions">
                  <ul className="text-sm">{c.evidence.manufacturingFunctions.map((x) => <li key={x.label}>{x.label} ({x.count})</li>)}</ul>
                </Evidence>
                <Evidence title="AI technologies">
                  <ul className="text-sm">{c.evidence.aiTechnologies.map((x) => <li key={x.label}>{x.label} ({x.count})</li>)}</ul>
                </Evidence>
              </div>
              <Evidence title={`Supporting use cases (${c.evidence.useCases.length})`}>
                <ul className="text-sm">
                  {c.evidence.useCases.map((u) => (
                    <li key={u.id}>
                      <span className="mr-1 text-xs font-medium text-blue-600 dark:text-blue-400">{u.ref}</span>
                      <Link href={`/use-cases/${u.id}`} className="hover:underline">
                        {u.title}
                      </Link>{" "}
                      <span className="text-xs text-slate-500">— {u.maturity}; {u.outcome}; {u.source} ({u.confidence.toFixed(2)})</span>
                    </li>
                  ))}
                </ul>
              </Evidence>
              <Evidence title="Existing standards used by these use cases">
                {c.evidence.existingStandards.length === 0 ? (
                  <p className="text-xs text-slate-400">None reported.</p>
                ) : (
                  <ul className="text-sm">
                    {c.evidence.existingStandards.map((s) => (
                      <li key={s.key}>
                        {s.name} <span className="text-xs text-slate-500">({s.organization}{s.committee ? `, ${s.committee}` : ""}) — used by {s.usedBy}{s.addressesCategory ? "; partially addresses this category" : ""}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Evidence>
              <Evidence title="Existing standards limitations">
                <Quotes list={c.evidence.limitations} />
              </Evidence>
              <Evidence title="Current industry workarounds">
                <Quotes list={c.evidence.workarounds} />
              </Evidence>
              {DRAFT_SECTIONS.slice(4, 12).map((def) => c.draft && <DraftSection key={def.key} def={def} pkg={pkg} canReview={canReview} onPatch={patch} busy={!!busy} />)}
              <Evidence title="Research and development needs (submitters)">
                <Quotes list={c.evidence.rdNeeds} />
              </Evidence>
              <Evidence title="Suggested timeframe (submitter votes)">
                <p className="text-sm">
                  near {c.evidence.urgency.near}, mid {c.evidence.urgency.mid}, long {c.evidence.urgency.long}
                </p>
              </Evidence>
              {DRAFT_SECTIONS.slice(12, 13).map((def) => c.draft && <DraftSection key={def.key} def={def} pkg={pkg} canReview={canReview} onPatch={patch} busy={!!busy} />)}
              <Evidence title="Potential responsible organizations">
                <p className="text-sm">From the standards catalog: {c.evidence.suggestedOrganizations.join("; ") || "none"}</p>
                <p className="mt-1 text-xs font-medium text-slate-500">Suggested by submitters</p>
                <Quotes list={c.evidence.submitterSuggestedOrganizations} />
              </Evidence>
              {DRAFT_SECTIONS.slice(13).map((def) => c.draft && <DraftSection key={def.key} def={def} pkg={pkg} canReview={canReview} onPatch={patch} busy={!!busy} />)}
              {!c.draft && <p className="text-sm text-slate-500">Draft sections were not produced; the evidence above is complete and can be exported.</p>}
            </div>
          )}
        </>
      )}
    </Section>
  );
}

export type { DraftSections, DraftKey };
