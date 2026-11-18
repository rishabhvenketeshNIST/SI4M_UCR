import { NextRequest, NextResponse } from "next/server";
import { readFiltersFromSearchParams } from "@/lib/queryFilters";
import { standardsLandscape } from "@/lib/sdoAnalytics";

export const runtime = "nodejs";

// GET /api/sdo/standards?<facet filters> — every catalog standard with
// reported-use counts, "reported insufficient" counts and spread across
// sectors / functions / AI types.
export async function GET(req: NextRequest) {
  return NextResponse.json(await standardsLandscape(readFiltersFromSearchParams(req.nextUrl.searchParams)));
}
