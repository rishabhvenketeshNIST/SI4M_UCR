// Validation of a form-v7 answer document against src/lib/formDefinition.ts.
//
// Two levels share one pass:
//   draft  — only shape, length limits and allowed values; a title is the
//            single thing a draft must have (so it can be listed).
//   submit — additionally every `required` question that is visible, plus
//            the "if you start an optional section, finish it" rule and
//            the conditional sections (Agentic / Physical) when shown.
//
// Answers to hidden questions are dropped during normalization so stale
// values never persist. Free-text "Other" entries are allowed in option
// fields only where the question says so.

import {
  ALL_QUESTIONS,
  FORM,
  answerKeys,
  emptyAnswer,
  isEmptyAnswer,
  isQuestionVisible,
  isSectionStarted,
  isSectionVisible,
  type Answers,
  type BenefitAnswer,
  type Question,
  type RoadmapAnswer,
} from "@/lib/formDefinition";

export const USE_CASE_ACTIONS = ["draft", "submit"] as const;
export type UseCaseAction = (typeof USE_CASE_ACTIONS)[number];

export type FieldErrors = Record<string, string[]>;

export type ValidationResult =
  | { ok: true; answers: Answers }
  | { ok: false; errors: FieldErrors; answers: Answers };

const OTHER_MAX = 200;

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/** Coerces one raw answer into the canonical shape for its question type.
 *  Returns [value, error]. */
function normalizeOne(q: Question, raw: unknown): [unknown, string | null] {
  switch (q.type) {
    case "short-text":
    case "long-text": {
      const s = str(raw);
      const max = q.maxLength ?? (q.type === "short-text" ? 300 : 3000);
      if (s.length > max) return [s.slice(0, max), `Must be ${max.toLocaleString()} characters or fewer`];
      return [s, null];
    }
    case "yes-no": {
      const s = str(raw);
      if (s && s !== "yes" && s !== "no") return ["", "Answer yes or no"];
      return [s, null];
    }
    case "single": {
      const s = str(raw);
      if (!s) return ["", null];
      const known = (q.options ?? []).some((op) => op.key === s);
      if (!known && !q.allowOther) return ["", "Choose one of the listed options"];
      if (!known && s.length > OTHER_MAX) return [s.slice(0, OTHER_MAX), `"Other" must be ${OTHER_MAX} characters or fewer`];
      return [s, null];
    }
    case "multi": {
      const arr = Array.isArray(raw) ? raw.map(str).filter(Boolean) : [];
      const known = new Set((q.options ?? []).map((op) => op.key));
      const others = arr.filter((v) => !known.has(v));
      if (others.length > 0 && !q.allowOther) return [arr.filter((v) => known.has(v)), "Choose from the listed options"];
      if (others.length > 1) return [arr, 'Only one "Other" entry is allowed'];
      if (others.some((v) => v.length > OTHER_MAX)) return [arr, `"Other" must be ${OTHER_MAX} characters or fewer`];
      return [[...new Set(arr)], null];
    }
    case "benefit-matrix": {
      const v = (raw && typeof raw === "object" ? raw : {}) as Partial<BenefitAnswer>;
      const known = new Set((q.benefits ?? []).map((b) => b.key));
      const selected = Array.isArray(v.selected) ? [...new Set(v.selected.map(str).filter((k) => known.has(k)))] : [];
      const percent: Record<string, number | null> = {};
      let error: string | null = null;
      for (const k of selected) {
        const p = v.percent?.[k];
        if (p === null || p === undefined || p === ("" as unknown)) {
          percent[k] = null;
        } else {
          const n = typeof p === "number" ? p : Number(p);
          if (!Number.isFinite(n) || n < 0 || n > 1000) error = "Percentages must be numbers between 0 and 1000";
          percent[k] = Number.isFinite(n) ? n : null;
        }
      }
      return [{ selected, percent }, error];
    }
    case "roadmap-grid": {
      const v = (raw && typeof raw === "object" ? raw : {}) as Partial<RoadmapAnswer>;
      const rows = new Set((q.rows ?? []).map((r) => r.key));
      const cols = new Set((q.columns ?? []).map((c) => c.key));
      const timeframe: Record<string, string> = {};
      const notes: Record<string, string> = {};
      for (const [row, t] of Object.entries(v.timeframe ?? {})) {
        if (rows.has(row) && cols.has(str(t))) timeframe[row] = str(t);
      }
      for (const [row, n] of Object.entries(v.notes ?? {})) {
        if (rows.has(row) && str(n)) notes[row] = str(n).slice(0, 1000);
      }
      return [{ timeframe, notes }, null];
    }
  }
}

/** Validates and normalizes a raw answer document. */
export function validateAnswers(raw: unknown, level: UseCaseAction): ValidationResult {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const errors: FieldErrors = {};
  const answers: Answers = {};

  // Pass 1: shape + limits (visibility is evaluated on the normalized set).
  for (const q of ALL_QUESTIONS) {
    const [value, error] = normalizeOne(q, input[q.id]);
    answers[q.id] = value;
    if (error) errors[q.id] = [error];
  }

  // Pass 2: drop answers to hidden questions.
  for (const q of ALL_QUESTIONS) {
    if (!isQuestionVisible(q, answers)) answers[q.id] = emptyAnswer(q);
  }

  // A draft must at least have a title.
  if (!str(answers.title)) errors.title = ["Give the use case a title"];
  else if (level === "submit" && str(answers.title).length < 5) errors.title = ["Title must be at least 5 characters"];

  if (level === "submit") {
    for (const section of FORM) {
      if (!isSectionVisible(section, answers)) continue;
      const enforce = !section.optional || (section.requireIfStarted && isSectionStarted(section, answers));
      if (!enforce) continue;
      for (const q of section.questions) {
        if (!q.required || !isQuestionVisible(q, answers)) continue;
        if (isEmptyAnswer(q, answers[q.id])) {
          errors[q.id] = [q.type === "multi" || q.type === "benefit-matrix" ? "Select at least one" : q.type === "roadmap-grid" ? "Mark every row (or N/A)" : "Required"];
          continue;
        }
        if (q.type === "roadmap-grid") {
          const v = answers[q.id] as RoadmapAnswer;
          const missing = (q.rows ?? []).filter((r) => r.key !== "other" && !v.timeframe[r.key]);
          if (missing.length > 0) errors[q.id] = [`Mark every row (or N/A): ${missing.map((r) => r.label.split(".")[0]).join(", ")} missing`];
        }
      }
    }
    // "Other" single answers must not be empty strings (already handled) — and
    // a critical gap must be one of the gap categories or a typed value.
    const critical = answerKeys(ALL_QUESTIONS.find((q) => q.id === "criticalGap")!, answers.criticalGap);
    if (critical.length === 0 && !errors.criticalGap) errors.criticalGap = ["Required"];
  }

  return Object.keys(errors).length === 0 ? { ok: true, answers } : { ok: false, errors, answers };
}

/** Reads the action out of a request body and validates its answers. */
export function parseUseCasePayload(body: unknown, action: UseCaseAction): ValidationResult {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const answers = b.answers && typeof b.answers === "object" ? b.answers : b;
  return validateAnswers(answers, action);
}
