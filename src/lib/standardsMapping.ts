// Standards applicability view for one use case.
//
// Status vocabulary (never conflated):
//   reported-use          the submitter selected the standard as used
//   reported-limitation   reported as used AND the submitter's "where did
//                         existing standards fall short" text names it
//   potential             an applicability rule in the catalog fires on
//                         the structured answers (not reported, not verified)
//   coverage-gap          a gap category the submitter reports that the
//                         standard would partially address — i.e. it is
//                         used but the gap persists
//   unassessed            everything else
// "Verified applicability" is reserved for a future human review step and
// is never produced automatically.

import type { Answers } from "@/lib/formDefinition";
import { answerKeys, getQuestion, optionLabel } from "@/lib/formDefinition";
import { STANDARDS, STANDARDS_BY_KEY, mentionsStandard, reportedStandards, type StandardRecord } from "@/lib/standardsCatalog";

export type ApplicabilityStatus = "reported-use" | "reported-limitation" | "potential" | "coverage-gap" | "unassessed";

export type ApplicabilityEntry = {
  key: string;
  name: string;
  organization: string;
  committee?: string;
  domain: string;
  covers: string;
  statuses: ApplicabilityStatus[];
  /** Why a rule fired (potential) or which gap categories it would address (coverage-gap). */
  notes: string[];
  overlaps: string[];
  complements: string[];
  /** Free-text "Other" entry from the submitter, not in the catalog. */
  freeText?: boolean;
};

export type ApplicabilityView = {
  reported: ApplicabilityEntry[];
  potential: ApplicabilityEntry[];
  gapCategories: { key: string; label: string; critical: boolean; addressedBy: string[] }[];
  limitationText: string;
  gapText: string;
};

function makeHas(a: Answers) {
  return (qid: string, ...keys: string[]) => {
    const q = getQuestion(qid);
    if (!q) return false;
    const have = answerKeys(q, a[qid]);
    if (q.type === "short-text" || q.type === "long-text") return typeof a[qid] === "string" && (a[qid] as string).trim() !== "";
    if (keys.length === 0) return have.length > 0;
    return keys.some((k) => have.includes(k));
  };
}

export function buildApplicabilityView(a: Answers): ApplicabilityView {
  const has = makeHas(a);
  const used = reportedStandards(a);
  const usedSet = new Set(used);
  const limitationText = typeof a.standardsShortfall === "string" ? a.standardsShortfall : "";
  const gapText = typeof a.gapDetail === "string" ? a.gapDetail : "";
  const gapQ = getQuestion("gapCategories")!;
  const gapKeys = answerKeys(gapQ, a.gapCategories);
  const critical = typeof a.criticalGap === "string" ? a.criticalGap : "";

  const entryFor = (s: StandardRecord | undefined, key: string): ApplicabilityEntry => ({
    key,
    name: s?.name ?? key,
    organization: s?.organization ?? "Not in catalog (submitter free text)",
    committee: s?.committee,
    domain: s?.domain ?? "web",
    covers: s?.covers ?? "",
    statuses: [],
    notes: [],
    overlaps: s?.overlaps ?? [],
    complements: s?.complements ?? [],
    freeText: !s,
  });

  const reported: ApplicabilityEntry[] = used.map((key) => {
    const s = STANDARDS_BY_KEY.get(key);
    const e = entryFor(s, key);
    e.statuses.push("reported-use");
    if (s && limitationText && mentionsStandard(limitationText, s)) {
      e.statuses.push("reported-limitation");
      e.notes.push("Named in the submitter's account of where existing standards fell short.");
    }
    const addressed = (s?.addresses ?? []).filter((g) => gapKeys.includes(g));
    if (addressed.length > 0) {
      e.statuses.push("coverage-gap");
      e.notes.push(`Used, yet the submitter still reports a gap it partially addresses: ${addressed.map((g) => optionLabel("gapCategories", g)).join(", ")}.`);
    }
    return e;
  });

  const potential: ApplicabilityEntry[] = STANDARDS.filter((s) => !usedSet.has(s.key) && s.appliesWhen && s.appliesWhen(a, has)).map((s) => {
    const e = entryFor(s, s.key);
    e.statuses.push("potential");
    e.notes.push(`Potentially applicable because ${s.appliesBecause ?? "an applicability rule matched"}. Not reported by the submitter; not verified.`);
    const addressed = (s.addresses ?? []).filter((g) => gapKeys.includes(g));
    if (addressed.length > 0) e.notes.push(`May partially address a reported gap: ${addressed.map((g) => optionLabel("gapCategories", g)).join(", ")}.`);
    return e;
  });

  const gapCategories = gapKeys.map((g) => ({
    key: g,
    label: optionLabel("gapCategories", g),
    critical: g === critical,
    addressedBy: STANDARDS.filter((s) => s.addresses?.includes(g)).map((s) => s.key),
  }));

  return { reported, potential, gapCategories, limitationText, gapText };
}

export const STATUS_LABELS: Record<ApplicabilityStatus, string> = {
  "reported-use": "Reported use",
  "reported-limitation": "Reported limitation",
  potential: "Potential applicability",
  "coverage-gap": "Coverage gap",
  unassessed: "Unassessed",
};
