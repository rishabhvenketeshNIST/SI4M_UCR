import { CRITERIA, DEFAULT_WEIGHTS, WEIGHT_PRESETS } from "@/lib/prioritization";
import { prisma } from "@/lib/prisma";
import PrioritizationClient from "./PrioritizationClient";

export const dynamic = "force-dynamic";

export default async function SdoPrioritizationPage() {
  const gapCount = await prisma.standardsGap.count();
  return <PrioritizationClient criteria={CRITERIA} presets={WEIGHT_PRESETS} defaults={DEFAULT_WEIGHTS} hasGaps={gapCount > 0} />;
}
