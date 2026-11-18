import { NextRequest, NextResponse } from "next/server";
import { parseWeights } from "@/lib/prioritization";
import { buildRoadmap } from "@/lib/roadmap";

export const runtime = "nodejs";

// GET /api/sdo/roadmap?weights=<json>&approvedOnly=1 — gaps by timeframe.
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("weights");
  let weights = parseWeights(undefined);
  if (raw) {
    try {
      weights = parseWeights(JSON.parse(raw));
    } catch {
      /* defaults */
    }
  }
  const roadmap = await buildRoadmap(weights, { approvedOnly: req.nextUrl.searchParams.get("approvedOnly") === "1" });
  return NextResponse.json(roadmap);
}
