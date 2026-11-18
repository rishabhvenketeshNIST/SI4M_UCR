import type { UseCase } from "@prisma/client";
import { emptyAnswers, type Answers } from "@/lib/formDefinition";

// The API/UI shape of a use case: the row minus the raw embedding and the
// submitter's email, with the JSON answer document parsed.

export type SerializedUseCase = Omit<UseCase, "embedding" | "submitterEmail" | "answers"> & {
  answers: Answers;
};

export function parseAnswers(raw: string | null | undefined): Answers {
  const base = emptyAnswers();
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? { ...base, ...parsed } : base;
  } catch {
    return base;
  }
}

/** Strips the raw embedding blob and submitter email, and parses answers. */
export function serializeUseCase(uc: UseCase): SerializedUseCase {
  const { embedding: _embedding, submitterEmail: _email, answers, ...rest } = uc;
  return { ...rest, answers: parseAnswers(answers) };
}
