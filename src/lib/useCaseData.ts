// Helpers for moving a use case between its representations:
//   answers    — the form's answer document (Answers), also what a
//                UseCaseRevision stores in `data`
//   columns    — the UseCase row (title/summary mirrored + answers JSON)
//   facets     — one row per categorical (question, value) for filtering
//   serialized — the API/UI shape (src/lib/serialize.ts)
// Create, update and revision-approval all funnel through here.
// No Prisma client / Next.js imports — safe for client components.

import type { UseCase } from "@prisma/client";
import {
  ALL_QUESTIONS,
  FILTER_QUESTIONS,
  answerKeys,
  displayAnswer,
  emptyAnswers,
  getQuestion,
  isEmptyAnswer,
  isQuestionVisible,
  type Answers,
  type Question,
} from "@/lib/formDefinition";
import { parseAnswers, type SerializedUseCase } from "@/lib/serialize";

export type FacetRow = { fieldId: string; value: string };

/** Mirrored columns + JSON for a UseCase row. */
export function answersToColumns(answers: Answers) {
  return {
    title: typeof answers.title === "string" ? answers.title.trim() : "",
    summary: typeof answers.summary === "string" ? answers.summary.trim() : "",
    answers: JSON.stringify(answers),
  };
}

/** The facet rows for an answer document (only visible, filterable questions). */
export function facetRows(answers: Answers): FacetRow[] {
  const rows: FacetRow[] = [];
  for (const q of FILTER_QUESTIONS) {
    if (!isQuestionVisible(q, answers)) continue;
    for (const value of answerKeys(q, answers[q.id])) rows.push({ fieldId: q.id, value });
  }
  return rows;
}

/** Pre-fills the form from a stored use case (raw row or serialized). */
export function answersFromUseCase(uc: UseCase | SerializedUseCase): Answers {
  const raw = (uc as { answers: unknown }).answers;
  if (typeof raw === "string") return parseAnswers(raw);
  return { ...emptyAnswers(), ...((raw as Answers) ?? {}) };
}

/** "What it would look like if approved": a serialized use case with a
 *  different answer document. */
export function applyAnswers(base: SerializedUseCase, answers: Answers): SerializedUseCase {
  const cols = answersToColumns(answers);
  return { ...base, title: cols.title, summary: cols.summary, answers };
}

/** The text that feeds the semantic-search embedding: every question
 *  flagged `search`, with the title and summary first. */
export function embeddingText(answers: Answers): string {
  return ALL_QUESTIONS.filter((q) => q.flags?.search)
    .map((q) => displayAnswer(q, answers[q.id]))
    .filter(Boolean)
    .join("\n\n");
}

export type AnswerDiff = { key: string; label: string; before: string; after: string };

/** Fields whose display value differs between two answer documents. */
export function diffAnswers(before: Answers, after: Answers): AnswerDiff[] {
  const diffs: AnswerDiff[] = [];
  for (const q of ALL_QUESTIONS) {
    const a = isQuestionVisible(q, before) ? displayAnswer(q, before[q.id]) : "";
    const b = isQuestionVisible(q, after) ? displayAnswer(q, after[q.id]) : "";
    if (a !== b) diffs.push({ key: q.id, label: q.label, before: a, after: b });
  }
  return diffs;
}

/** Questions with a non-empty, visible answer — for read-only rendering. */
export function answeredQuestions(answers: Answers): Question[] {
  return ALL_QUESTIONS.filter((q) => isQuestionVisible(q, answers) && !isEmptyAnswer(q, answers[q.id]));
}

export function questionLabel(id: string): string {
  return getQuestion(id)?.label ?? id;
}
