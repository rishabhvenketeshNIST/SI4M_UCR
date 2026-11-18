import type { DraftSections } from "@/lib/contributions";

// Human review of technical contribution packages.
//
// A package stores the model's draft sections verbatim (`content.draft`).
// Reviewers never overwrite them: their edits live in `reviewedContent`
// (one entry per edited section) and their verdicts and notes in
// `sectionReviews`. The page and the export show the *effective* draft
// (reviewer text where it exists, model text otherwise) and label each
// section accordingly. Regeneration can be guided by the notes, and accepted
// sections are carried over to the new package. Pure functions; tested.

export type ReviewState = "pending" | "accepted" | "needsWork";
export type SectionReview = { state: ReviewState; note: string; updatedAt: string; userId: string | null };
export type SectionReviews = Partial<Record<DraftKey, SectionReview>>;
export type DraftEdits = Partial<DraftSections>;
export type PackageStatus = "draft" | "under_review" | "approved";

export const PACKAGE_STATUSES: PackageStatus[] = ["draft", "under_review", "approved"];
export const PACKAGE_STATUS_LABELS: Record<PackageStatus, string> = { draft: "Draft", under_review: "Under review", approved: "Approved" };

export type DraftKey = keyof DraftSections;
export type SectionKind = "text" | "list" | "items";
export type SectionDef = { key: DraftKey; label: string; kind: SectionKind; fields?: string[] };

/** Draft sections in document order, with how each one is edited. */
export const DRAFT_SECTIONS: SectionDef[] = [
  { key: "problemStatement", label: "Problem statement", kind: "text" },
  { key: "manufacturingContext", label: "Manufacturing context", kind: "text" },
  { key: "proposedOpportunity", label: "Proposed standardization opportunity", kind: "text" },
  { key: "potentialScope", label: "Potential scope", kind: "text" },
  { key: "technicalRequirements", label: "Potential technical requirements", kind: "items", fields: ["statement", "rationale", "refs"] },
  { key: "interfacesAndData", label: "Relevant interfaces and data requirements", kind: "text" },
  { key: "performanceMetrics", label: "Potential performance metrics", kind: "items", fields: ["metric", "definition", "refs"] },
  { key: "testMethods", label: "Potential test methods", kind: "items", fields: ["method", "description", "refs"] },
  { key: "verificationValidation", label: "Verification and validation considerations", kind: "text" },
  { key: "uncertaintyQuantification", label: "Uncertainty quantification considerations", kind: "text" },
  { key: "safetyAndRisk", label: "Safety and risk considerations", kind: "text" },
  { key: "researchNeeds", label: "Research and development needs", kind: "items", fields: ["need", "refs"] },
  { key: "suggestedTimeframe", label: "Suggested timeframe", kind: "text" },
  { key: "assumptions", label: "Assumptions made in the draft", kind: "list" },
  { key: "insufficientEvidence", label: "Where evidence is insufficient", kind: "list" },
  { key: "committeeBriefing", label: "Committee briefing", kind: "text" },
];

export const DRAFT_KEYS = DRAFT_SECTIONS.map((s) => s.key);

export function sectionDef(key: string): SectionDef | undefined {
  return DRAFT_SECTIONS.find((s) => s.key === key);
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}

export function parseReviews(raw: string | null | undefined): SectionReviews {
  const v = parseJson<Record<string, unknown>>(raw, {});
  const out: SectionReviews = {};
  for (const k of DRAFT_KEYS) {
    const r = v[k];
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const state = o.state === "accepted" || o.state === "needsWork" ? o.state : "pending";
    out[k] = { state, note: typeof o.note === "string" ? o.note : "", updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : "", userId: typeof o.userId === "string" ? o.userId : null };
  }
  return out;
}

export function parseEdits(raw: string | null | undefined): DraftEdits {
  const v = parseJson<Record<string, unknown>>(raw, {});
  const out: DraftEdits = {};
  for (const k of DRAFT_KEYS) if (k in v && validateSectionValue(k, v[k])) (out as Record<string, unknown>)[k] = v[k];
  return out;
}

/** Type-checks a section value against its kind (text, list of strings, or
 *  list of objects with the declared string/refs fields). */
export function validateSectionValue(key: string, value: unknown): boolean {
  const def = sectionDef(key);
  if (!def) return false;
  if (def.kind === "text") return typeof value === "string";
  if (!Array.isArray(value)) return false;
  if (def.kind === "list") return value.every((x) => typeof x === "string");
  return value.every((item) => {
    if (!item || typeof item !== "object") return false;
    const o = item as Record<string, unknown>;
    return (def.fields ?? []).every((f) => (f === "refs" ? Array.isArray(o[f]) && (o[f] as unknown[]).every((r) => typeof r === "string") : typeof o[f] === "string"));
  });
}

/** Reviewer text where it exists, model text otherwise. */
export function effectiveDraft(original: DraftSections | null, edits: DraftEdits): DraftSections | null {
  if (!original) return null;
  return { ...original, ...edits } as DraftSections;
}

export type SectionProvenance = "ai" | "edited" | "reviewed" | "needsWork";

/** What to label a section: reviewer-edited, accepted as written, flagged, or untouched model text. */
export function sectionProvenance(key: DraftKey, reviews: SectionReviews, edits: DraftEdits): SectionProvenance {
  const state = reviews[key]?.state ?? "pending";
  if (state === "needsWork") return "needsWork";
  if (key in edits) return "edited";
  if (state === "accepted") return "reviewed";
  return "ai";
}

export function reviewSummary(reviews: SectionReviews, edits: DraftEdits): { accepted: number; needsWork: number; pending: number; edited: number } {
  let accepted = 0, needsWork = 0, pending = 0;
  for (const k of DRAFT_KEYS) {
    const s = reviews[k]?.state ?? "pending";
    if (s === "accepted") accepted++;
    else if (s === "needsWork") needsWork++;
    else pending++;
  }
  return { accepted, needsWork, pending, edited: Object.keys(edits).length };
}

/** What a regenerated package inherits: accepted sections keep their text
 *  (reviewer-edited or model) and their accepted verdict; everything else
 *  starts fresh. */
export function carryOver(previous: DraftSections | null, edits: DraftEdits, reviews: SectionReviews): { edits: DraftEdits; reviews: SectionReviews } {
  const outEdits: DraftEdits = {};
  const outReviews: SectionReviews = {};
  for (const k of DRAFT_KEYS) {
    if (reviews[k]?.state !== "accepted") continue;
    const text = k in edits ? edits[k] : previous?.[k];
    if (text === undefined) continue;
    (outEdits as Record<string, unknown>)[k] = text;
    outReviews[k] = reviews[k]!;
  }
  return { edits: outEdits, reviews: outReviews };
}

function sectionToText(key: DraftKey, value: unknown): string {
  const def = sectionDef(key)!;
  if (def.kind === "text") return String(value ?? "");
  if (def.kind === "list") return ((value as string[]) ?? []).map((x) => `- ${x}`).join("\n");
  return ((value as Record<string, unknown>[]) ?? []).map((item) => `- ${(def.fields ?? []).map((f) => (f === "refs" ? `[${((item[f] as string[]) ?? []).join(", ")}]` : String(item[f] ?? ""))).join(" — ")}`).join("\n");
}

/** Reviewer guidance appended to the drafting prompt on a guided regeneration. */
export function guidanceText(previous: DraftSections | null, edits: DraftEdits, reviews: SectionReviews): string {
  if (!previous) return "";
  const eff = effectiveDraft(previous, edits)!;
  const accepted = DRAFT_SECTIONS.filter((s) => reviews[s.key]?.state === "accepted");
  const needsWork = DRAFT_SECTIONS.filter((s) => reviews[s.key]?.state === "needsWork");
  const lines: string[] = ["", "REVIEWER FEEDBACK ON THE PREVIOUS DRAFT", "A subject-matter reviewer has read the previous draft. Follow these instructions:"];
  if (accepted.length) {
    lines.push("", "Sections ACCEPTED by the reviewer — reproduce them verbatim (they will be carried over regardless):");
    for (const s of accepted) lines.push(`## ${s.label}`, sectionToText(s.key, eff[s.key]));
  }
  if (needsWork.length) {
    lines.push("", "Sections the reviewer marked NEEDS WORK — revise each one according to the note, keeping to the evidence:");
    for (const s of needsWork) lines.push(`## ${s.label}`, `Reviewer note: ${reviews[s.key]?.note || "(no note)"}`, `Previous text:`, sectionToText(s.key, eff[s.key]));
  }
  const rest = DRAFT_SECTIONS.filter((s) => !accepted.includes(s) && !needsWork.includes(s));
  if (rest.length) lines.push("", `Sections without a verdict (${rest.map((s) => s.label).join("; ")}): improve them where the evidence allows, otherwise keep them close to the previous draft.`);
  return lines.join("\n");
}
