// Server-side persistence helpers shared by the create / update / approve
// routes: write the answer document, its mirrored columns, its facet rows
// and (best-effort) its search embedding in one place.

import { prisma } from "@/lib/prisma";
import { embedText } from "@/lib/embeddings";
import type { Answers } from "@/lib/formDefinition";
import { answersToColumns, embeddingText, facetRows } from "@/lib/useCaseData";

export async function safeEmbed(answers: Answers): Promise<string | null> {
  try {
    const text = embeddingText(answers);
    if (!text.trim()) return null;
    return JSON.stringify(await embedText(text));
  } catch (err) {
    // Semantic search is best-effort — a use case with no embedding still
    // works for structured queries, so never fail the save over it.
    console.error("Failed to compute embedding for use case:", err);
    return null;
  }
}

/** Column data (title, summary, answers JSON, embedding) for a create/update. */
export async function writeDataFor(answers: Answers) {
  return { ...answersToColumns(answers), embedding: await safeEmbed(answers) };
}

/** Replaces a use case's facet rows with those derived from `answers`. */
export async function syncFacets(useCaseId: string, answers: Answers) {
  const rows = facetRows(answers);
  await prisma.$transaction([
    prisma.useCaseFacet.deleteMany({ where: { useCaseId } }),
    ...(rows.length > 0 ? [prisma.useCaseFacet.createMany({ data: rows.map((r) => ({ useCaseId, ...r })) })] : []),
  ]);
}
