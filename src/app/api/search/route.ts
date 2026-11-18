import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cosineSimilarity, embedText } from "@/lib/embeddings";
import { serializeUseCase } from "@/lib/serialize";
import { buildUseCaseWhere, readFiltersFromBody } from "@/lib/queryFilters";
import { PUBLISHED_WHERE } from "@/lib/useCaseWorkflow";

export const runtime = "nodejs";

// POST /api/search — free-text "describe your problem" semantic search.
// Body: { q: string, limit?: number, ...filters }
// `filters` is any subset of the dimensions in src/lib/queryFilters.ts, each
// a string array (match ANY selected value within a dimension; dimensions
// AND together) — same contract as GET /api/use-cases.
//
// Structured filters narrow the candidate set first (plain SQL), then
// results are ranked by cosine similarity between the query embedding and
// each use case's stored embedding — so free-text search and structured
// queries compose rather than being two disconnected features. Only
// published use cases are searchable.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const q = typeof body?.q === "string" ? body.q.trim() : "";
  if (!q) {
    return NextResponse.json({ error: "q (query text) is required" }, { status: 400 });
  }

  const limit = typeof body?.limit === "number" ? body.limit : undefined;
  const where = { AND: [...buildUseCaseWhere(readFiltersFromBody(body)).AND, PUBLISHED_WHERE] };

  const candidates = await prisma.useCase.findMany({ where });

  const queryEmbedding = await embedText(q);

  const ranked = candidates
    .filter((uc) => !!uc.embedding)
    .map((uc) => {
      const embedding = JSON.parse(uc.embedding as string) as number[];
      return { useCase: uc, score: cosineSimilarity(queryEmbedding, embedding) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit && limit > 0 ? limit : 20);

  return NextResponse.json({
    results: ranked.map((r) => ({ ...serializeUseCase(r.useCase), score: r.score })),
  });
}
