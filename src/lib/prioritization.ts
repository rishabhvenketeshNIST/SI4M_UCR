// Transparent, configurable prioritization of consolidated standards gaps.
//
// Every criterion is a 0–1 value computed from the supporting use cases'
// structured answers with a stated formula; the total is a weighted sum
// (weights normalized to 1). The output carries each criterion's value,
// weight, contribution and a one-line explanation, so a reader can audit
// the number. It is decision support, not a measure of necessity — the UI
// says so and shows evidence counts and confidence next to every score.
//
// Pure functions: no DB access. `GapAggregates` is computed once per gap
// at register rebuild (src/lib/gapIntelligence.ts) and stored.

export type GapAggregates = {
  supportCount: number; // use cases naming the gap as most critical (strong evidence)
  categoryCount: number; // use cases listing the category among their gaps (weaker evidence)
  maxSupportInRegister: number;
  sectors: string[];
  functions: string[];
  aiTypes: string[];
  sectorsInRepository: number;
  aiTypesInRepository: number;
  maturity: Record<string, number>; // conceptRd, pilotPoc, scaling, fullyScaled, pausedDiscontinued
  outcomes: Record<string, number>; // success, partialSuccess, inconclusive, unsuccessful, tooEarly
  safetyCritical: number; // count with safetyCritical = yes
  severity: Record<string, number>; // moderate, severe, catastrophic
  barriers: Record<string, number>;
  timeframes: { near: number; mid: number; long: number };
  quantified: number; // count reporting at least one quantified benefit percent
  paybackKnown: number; // count with payback < 6mo | 6–18 | >18
  investmentHigh: number; // count with investment ≥ $250k
  transferabilityHigh: number; // count answering transferability = high
  transferabilityAnswered: number;
  standardsUsedAny: number; // count using at least one standard
  standardsAddressing: number; // count using a standard that partially addresses the category
  rdNeededNo: number;
  rdNeededYesMaybe: number;
  verifiedAny: number; // count with verificationScope other than none
  meanConfidence: number; // mean cosine similarity of statements to the cluster medoid
};

export type CriterionKey =
  | "prevalence"
  | "deploymentImpact"
  | "safety"
  | "economic"
  | "urgency"
  | "transferability"
  | "technologyRelevance"
  | "evidenceStrength"
  | "coverageGap"
  | "researchReadiness";

export type Criterion = { key: CriterionKey; label: string; description: string };

export const CRITERIA: Criterion[] = [
  { key: "prevalence", label: "Prevalence", description: "Supporting use cases relative to the most-supported gap (strong evidence counts fully, category-only evidence at a third)." },
  { key: "deploymentImpact", label: "Deployment impact", description: "Share of supporting use cases that were partially successful, inconclusive, unsuccessful or paused, plus those blocked by standards/interoperability, trust or regulatory barriers." },
  { key: "safety", label: "Safety criticality", description: "Share of supporting use cases that are safety-critical, weighted by reported severity (moderate 0.5, severe 0.8, catastrophic 1)." },
  { key: "economic", label: "Economic impact", description: "Share reporting quantified benefits or a known payback, and share with investment of $250k or more." },
  { key: "urgency", label: "Urgency", description: "Timeframe votes: near-term 1, mid-term 0.5, long-term 0.2, averaged over supporting use cases." },
  { key: "transferability", label: "Transferability", description: "Sectors affected as a share of sectors in the repository, blended with the share of submitters rating transferability high." },
  { key: "technologyRelevance", label: "Technology relevance", description: "AI technology types affected as a share of types in the repository." },
  { key: "evidenceStrength", label: "Evidence strength", description: "Share of supporting use cases at scaling or production maturity, share with any verification, and how consistently the statements describe the same gap." },
  { key: "coverageGap", label: "Existing coverage gap", description: "1 minus the share of supporting use cases already using a standard that partially addresses this category (a gap nobody's standards touch scores higher)." },
  { key: "researchReadiness", label: "Research readiness", description: "Share answering that no further R&D is needed; unanswered counts as 0.5." },
];

export type Weights = Record<CriterionKey, number>;

export const DEFAULT_WEIGHTS: Weights = {
  prevalence: 2,
  deploymentImpact: 1.5,
  safety: 1.5,
  economic: 1,
  urgency: 1.5,
  transferability: 1,
  technologyRelevance: 0.5,
  evidenceStrength: 1,
  coverageGap: 1,
  researchReadiness: 0.5,
};

export const WEIGHT_PRESETS: Record<string, Weights> = {
  balanced: DEFAULT_WEIGHTS,
  equal: Object.fromEntries(CRITERIA.map((c) => [c.key, 1])) as Weights,
  "safety-first": { ...DEFAULT_WEIGHTS, safety: 4, deploymentImpact: 2 },
  "economic-first": { ...DEFAULT_WEIGHTS, economic: 4, prevalence: 3 },
  "urgency-first": { ...DEFAULT_WEIGHTS, urgency: 4, researchReadiness: 2 },
};

function share(n: number, d: number): number {
  return d > 0 ? Math.min(1, n / d) : 0;
}

export type CriterionScore = { key: CriterionKey; value: number; weight: number; contribution: number; explanation: string };

export type GapScore = {
  total: number; // 0–100
  criteria: CriterionScore[];
  confidence: "low" | "medium" | "high";
  confidenceReason: string;
};

export function scoreGap(g: GapAggregates, weights: Weights = DEFAULT_WEIGHTS): GapScore {
  const n = g.supportCount;
  const total = Object.values(weights).reduce((a, b) => a + b, 0) || 1;
  const nonSuccess = (g.outcomes.partialSuccess ?? 0) + (g.outcomes.inconclusive ?? 0) + (g.outcomes.unsuccessful ?? 0) + (g.maturity.pausedDiscontinued ?? 0);
  const blocked = (g.barriers.standardsInteroperability ?? 0) + (g.barriers.lackOfTrust ?? 0) + (g.barriers.regulatory ?? 0);
  const sev = (g.severity.moderate ?? 0) * 0.5 + (g.severity.severe ?? 0) * 0.8 + (g.severity.catastrophic ?? 0) * 1;
  const tfVotes = g.timeframes.near + g.timeframes.mid + g.timeframes.long;

  const values: Record<CriterionKey, [number, string]> = {
    prevalence: [share(n + g.categoryCount / 3, g.maxSupportInRegister || 1), `${n} use cases name it as most critical (+${g.categoryCount} list the category); most-supported gap has ${g.maxSupportInRegister}`],
    deploymentImpact: [Math.min(1, 0.6 * share(nonSuccess, n) + 0.4 * share(blocked, n)), `${nonSuccess} of ${n} not clearly successful; ${blocked} blocked by standards, trust or regulatory barriers`],
    safety: [share(sev, n), `${g.safetyCritical} of ${n} safety-critical (severity-weighted ${sev.toFixed(1)})`],
    economic: [Math.min(1, 0.5 * share(g.quantified + g.paybackKnown, 2 * n) + 0.5 * share(g.investmentHigh, n)), `${g.quantified} quantified benefits, ${g.paybackKnown} known payback, ${g.investmentHigh} invested ≥ $250k`],
    urgency: [tfVotes > 0 ? (g.timeframes.near * 1 + g.timeframes.mid * 0.5 + g.timeframes.long * 0.2) / tfVotes : 0.5, `votes: near ${g.timeframes.near}, mid ${g.timeframes.mid}, long ${g.timeframes.long}`],
    transferability: [Math.min(1, 0.6 * share(g.sectors.length, g.sectorsInRepository) + 0.4 * share(g.transferabilityHigh, Math.max(1, g.transferabilityAnswered))), `${g.sectors.length} of ${g.sectorsInRepository} sectors; ${g.transferabilityHigh} of ${g.transferabilityAnswered} rate transferability high`],
    technologyRelevance: [share(g.aiTypes.length, g.aiTypesInRepository), `${g.aiTypes.length} of ${g.aiTypesInRepository} AI technology types`],
    evidenceStrength: [Math.min(1, 0.4 * share((g.maturity.scaling ?? 0) + (g.maturity.fullyScaled ?? 0), n) + 0.3 * share(g.verifiedAny, n) + 0.3 * Math.max(0, g.meanConfidence)), `${(g.maturity.scaling ?? 0) + (g.maturity.fullyScaled ?? 0)} at scaling/production, ${g.verifiedAny} with verification, statement consistency ${g.meanConfidence.toFixed(2)}`],
    coverageGap: [1 - share(g.standardsAddressing, n), `${g.standardsAddressing} of ${n} already use a standard that partially addresses this category`],
    researchReadiness: [g.rdNeededNo + g.rdNeededYesMaybe > 0 ? (g.rdNeededNo + 0.5 * (n - g.rdNeededNo - g.rdNeededYesMaybe)) / n : 0.5, `${g.rdNeededNo} say no R&D needed, ${g.rdNeededYesMaybe} say yes/maybe, rest unanswered`],
  };

  const criteria: CriterionScore[] = CRITERIA.map((c) => {
    const [value, explanation] = values[c.key];
    const weight = weights[c.key] / total;
    return { key: c.key, value: Math.round(value * 1000) / 1000, weight: Math.round(weight * 1000) / 1000, contribution: Math.round(value * weight * 1000) / 1000, explanation };
  });
  const score = criteria.reduce((s, c) => s + c.value * (weights[c.key] / total), 0) * 100;

  let confidence: GapScore["confidence"] = "low";
  let confidenceReason = `${n} supporting use case${n === 1 ? "" : "s"}`;
  if (n >= 5 && g.meanConfidence >= 0.6) {
    confidence = "high";
    confidenceReason += ", consistent statements";
  } else if (n >= 3) {
    confidence = "medium";
  }
  if (n < 3) confidenceReason += " — treat as indicative only";

  return { total: Math.round(score * 10) / 10, criteria, confidence, confidenceReason };
}

/** Rank position of each gap under several weight presets, to show how
 *  sensitive the ordering is to weighting assumptions. */
export function sensitivity(gaps: { id: string; aggregates: GapAggregates }[], presets: Record<string, Weights> = WEIGHT_PRESETS): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const [name, w] of Object.entries(presets)) {
    const ranked = gaps.map((g) => ({ id: g.id, s: scoreGap(g.aggregates, w).total })).sort((a, b) => b.s - a.s);
    ranked.forEach((r, i) => {
      out[r.id] = out[r.id] ?? {};
      out[r.id][name] = i + 1;
    });
  }
  return out;
}

export function parseWeights(raw: unknown): Weights {
  const w = { ...DEFAULT_WEIGHTS };
  if (raw && typeof raw === "object") {
    for (const c of CRITERIA) {
      const v = Number((raw as Record<string, unknown>)[c.key]);
      if (Number.isFinite(v) && v >= 0 && v <= 10) w[c.key] = v;
    }
  }
  return w;
}
