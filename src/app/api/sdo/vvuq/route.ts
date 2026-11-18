import { NextRequest, NextResponse } from "next/server";
import { readFiltersFromSearchParams } from "@/lib/queryFilters";
import { loadDocs } from "@/lib/sdoAnalytics";
import { analyzeVvuq } from "@/lib/vvuq";

export const runtime = "nodejs";

// GET /api/sdo/vvuq?<facet filters> — verification, validation and
// uncertainty-quantification practices across published use cases, with
// rule-derived weaknesses and benchmarking opportunities (each listing the
// use cases it is based on).
export async function GET(req: NextRequest) {
  const docs = await loadDocs(readFiltersFromSearchParams(req.nextUrl.searchParams));
  const analysis = analyzeVvuq(docs);
  const titles = Object.fromEntries(docs.map((d) => [d.id, d.title]));
  return NextResponse.json({ analysis, titles });
}
