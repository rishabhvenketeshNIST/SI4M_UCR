import { NextRequest, NextResponse } from "next/server";
import { readFiltersFromSearchParams } from "@/lib/queryFilters";
import { computeOverview } from "@/lib/sdoAnalytics";

export const runtime = "nodejs";

// GET /api/sdo/overview?<facet filters> — deterministic landscape, standards,
// gap and adoption aggregates over published use cases. Public: it only
// ever counts published records, so no restricted submission is exposed.
export async function GET(req: NextRequest) {
  const overview = await computeOverview(readFiltersFromSearchParams(req.nextUrl.searchParams));
  return NextResponse.json(overview);
}
