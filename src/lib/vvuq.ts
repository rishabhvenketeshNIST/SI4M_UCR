// Verification, validation and uncertainty-quantification intelligence:
// deterministic analysis of assurance practices across a set of use cases
// (form sections Risk & assurance, Deployment, Physical AI, Lessons), and
// rule-derived opportunities for common benchmarks, test scenarios,
// metrics and validation procedures. Pure functions.

import { answerKeys, getQuestion, optionLabel, type Answers } from "@/lib/formDefinition";

export type Count = { key: string; label: string; count: number; share: number };

export type VvuqAnalysis = {
  total: number;
  verificationScope: Count[]; // what has been verified (input / output / database / whole system / none)
  verificationMethod: Count[]; // how (benchmark, held-out, shadow, field trial, expert review, twin, none)
  monitoringCadence: Count[];
  monitoringScope: Count[];
  failureManagement: Count[];
  deriskMethod: Count[]; // physical AI only
  digitalTwin: { yes: number; no: number; unanswered: number };
  modelLifecycle: Count[];
  /** Model-level testing without whole-system validation. */
  modelOnlyValidation: { count: number; share: number; useCaseIds: string[] };
  /** Safety-critical use cases with no formal monitoring or no verification. */
  safetyWithoutAssurance: { count: number; useCaseIds: string[] };
  /** Scaled/production use cases verified only ad hoc or not at all. */
  productionWithoutVerification: { count: number; useCaseIds: string[] };
  /** Claims quantified benefits but reports no verification method. */
  benefitsWithoutVerification: { count: number; useCaseIds: string[] };
  driftHandling: { dataDrift: number; modelDrift: number; neither: number };
  uncertaintyHandling: { vvuq: number; oodFiltering: number; rareEvent: number; physicalTotal: number };
  weaknesses: { title: string; detail: string; useCaseIds: string[] }[];
  opportunities: { title: string; rationale: string; evidenceCount: number; useCaseIds: string[] }[];
};

function tally(docs: { id: string; a: Answers }[], qid: string): Count[] {
  const q = getQuestion(qid)!;
  const counts = new Map<string, number>();
  for (const { a } of docs) for (const k of answerKeys(q, a[qid])) counts.set(k, (counts.get(k) ?? 0) + 1);
  const total = docs.length || 1;
  return [...(q.options ?? []).map((o) => o.key), ...[...counts.keys()].filter((k) => !q.options?.some((o) => o.key === k))].map((k) => ({
    key: k,
    label: optionLabel(qid, k),
    count: counts.get(k) ?? 0,
    share: Math.round(((counts.get(k) ?? 0) / total) * 1000) / 10,
  }));
}

function hasAny(a: Answers, qid: string, ...keys: string[]): boolean {
  const q = getQuestion(qid);
  if (!q) return false;
  const have = answerKeys(q, a[qid]);
  return keys.length ? keys.some((k) => have.includes(k)) : have.length > 0;
}

export function analyzeVvuq(docs: { id: string; a: Answers }[]): VvuqAnalysis {
  const total = docs.length;
  const physical = docs.filter((d) => hasAny(d.a, "aiTechnologyType", "physicalAi"));
  const ids = (pred: (a: Answers) => boolean) => docs.filter((d) => pred(d.a)).map((d) => d.id);

  const modelOnly = ids((a) => hasAny(a, "verificationScope", "outputVerified", "inputVerified", "databaseVerified") && !hasAny(a, "verificationScope", "wholeSystem"));
  const safetyNoAssurance = ids((a) => a.safetyCritical === "yes" && (hasAny(a, "verificationScope", "none") || hasAny(a, "monitoringCadence", "notMonitored") || hasAny(a, "monitoringScope", "noFormal")));
  const prodNoVerif = ids((a) => hasAny(a, "maturity", "scaling", "fullyScaled") && (hasAny(a, "verificationScope", "none") || hasAny(a, "verificationMethod", "noneAdHoc") || !hasAny(a, "verificationMethod")));
  const benefitsNoVerif = ids((a) => {
    const qb = a.quantifiedBenefit as { selected?: string[]; percent?: Record<string, number | null> } | undefined;
    const quantified = Object.values(qb?.percent ?? {}).some((v) => typeof v === "number");
    return quantified && (!hasAny(a, "verificationMethod") || hasAny(a, "verificationMethod", "noneAdHoc"));
  });
  const dataDrift = docs.filter((d) => hasAny(d.a, "monitoringScope", "dataDrift")).length;
  const modelDrift = docs.filter((d) => hasAny(d.a, "monitoringScope", "modelDrift")).length;
  const neither = docs.filter((d) => !hasAny(d.a, "monitoringScope", "dataDrift", "modelDrift")).length;
  const twinYes = docs.filter((d) => d.a.digitalTwinUsed === "yes").length;
  const twinNo = docs.filter((d) => d.a.digitalTwinUsed === "no").length;

  const weaknesses: VvuqAnalysis["weaknesses"] = [];
  if (modelOnly.length) weaknesses.push({ title: "Model-level testing without whole-system validation", detail: `${modelOnly.length} of ${total} verify inputs, outputs or data but never the integrated system — the level at which production and safety outcomes are decided.`, useCaseIds: modelOnly });
  if (safetyNoAssurance.length) weaknesses.push({ title: "Safety-critical use cases without formal verification or monitoring", detail: `${safetyNoAssurance.length} safety-critical use cases report no verification, no monitoring, or no formal monitoring scope.`, useCaseIds: safetyNoAssurance });
  if (prodNoVerif.length) weaknesses.push({ title: "Production deployments verified only ad hoc", detail: `${prodNoVerif.length} scaling or production use cases report no structured verification method.`, useCaseIds: prodNoVerif });
  if (benefitsNoVerif.length) weaknesses.push({ title: "Quantified benefits without a stated verification method", detail: `${benefitsNoVerif.length} report percentage improvements but no method by which performance was verified.`, useCaseIds: benefitsNoVerif });
  if (neither > total * 0.4) weaknesses.push({ title: "Drift is mostly unmonitored", detail: `${neither} of ${total} monitor neither data drift nor model drift.`, useCaseIds: ids((a) => !hasAny(a, "monitoringScope", "dataDrift", "modelDrift")) });

  const metricsGap = ids((a) => hasAny(a, "gapCategories", "metricsKpis") || hasAny(a, "gapCategories", "testMethods"));
  const benchmarkWanted = ids((a) => a.priorityOpportunity === "benchmarks" || a.priorityOpportunity === "conformanceTesting");
  const twinUsers = ids((a) => a.digitalTwinUsed === "yes" || hasAny(a, "verificationMethod", "digitalTwinSim") || hasAny(a, "deriskMethod", "virtualCommissioning"));
  const syntheticUsers = ids((a) => hasAny(a, "deriskMethod", "syntheticData"));
  const oodUsers = ids((a) => hasAny(a, "deriskMethod", "oodFiltering", "rareEventTesting", "vvuq"));
  const acceptance = ids((a) => hasAny(a, "verificationMethod", "fieldTrial", "expertReview") && hasAny(a, "gapCategories", "conformity", "testMethods"));

  const opportunities: VvuqAnalysis["opportunities"] = [
    { title: "Common AI benchmarks and reference datasets", rationale: "Submitters asking for benchmarks or conformance testing as their priority opportunity, plus those reporting metrics/test-method gaps.", evidenceCount: new Set([...benchmarkWanted, ...metricsGap]).size, useCaseIds: [...new Set([...benchmarkWanted, ...metricsGap])] },
    { title: "Whole-system validation procedure for AI-enabled manufacturing functions", rationale: "Use cases that validate only the model, never the integrated system.", evidenceCount: modelOnly.length, useCaseIds: modelOnly },
    { title: "Digital-twin validation and fidelity assessment method", rationale: "Use cases relying on twins or simulation for verification or de-risking, where twin fidelity itself is unassessed.", evidenceCount: twinUsers.length, useCaseIds: twinUsers },
    { title: "Synthetic-data provenance and acceptance criteria", rationale: "Physical AI use cases de-risked with generated data.", evidenceCount: syntheticUsers.length, useCaseIds: syntheticUsers },
    { title: "Uncertainty reporting and out-of-distribution handling for AI outputs", rationale: "Use cases already filtering OOD inputs or testing rare events, which need a common way to report uncertainty.", evidenceCount: oodUsers.length, useCaseIds: oodUsers },
    { title: "AI system acceptance criteria for field trials", rationale: "Field trials and expert reviews used as the verification method where conformity or test-method gaps are reported.", evidenceCount: acceptance.length, useCaseIds: acceptance },
    { title: "Drift monitoring requirements for deployed models", rationale: "Deployed use cases monitoring neither data nor model drift.", evidenceCount: neither, useCaseIds: ids((a) => !hasAny(a, "monitoringScope", "dataDrift", "modelDrift")) },
  ]
    .filter((o) => o.evidenceCount > 0)
    .sort((a, b) => b.evidenceCount - a.evidenceCount);

  return {
    total,
    verificationScope: tally(docs, "verificationScope"),
    verificationMethod: tally(docs, "verificationMethod"),
    monitoringCadence: tally(docs, "monitoringCadence"),
    monitoringScope: tally(docs, "monitoringScope"),
    failureManagement: tally(docs, "failureManagement"),
    deriskMethod: tally(physical, "deriskMethod"),
    digitalTwin: { yes: twinYes, no: twinNo, unanswered: total - twinYes - twinNo },
    modelLifecycle: tally(docs, "modelLifecycle"),
    modelOnlyValidation: { count: modelOnly.length, share: total ? Math.round((modelOnly.length / total) * 1000) / 10 : 0, useCaseIds: modelOnly },
    safetyWithoutAssurance: { count: safetyNoAssurance.length, useCaseIds: safetyNoAssurance },
    productionWithoutVerification: { count: prodNoVerif.length, useCaseIds: prodNoVerif },
    benefitsWithoutVerification: { count: benefitsNoVerif.length, useCaseIds: benefitsNoVerif },
    driftHandling: { dataDrift, modelDrift, neither },
    uncertaintyHandling: {
      vvuq: physical.filter((d) => hasAny(d.a, "deriskMethod", "vvuq")).length,
      oodFiltering: physical.filter((d) => hasAny(d.a, "deriskMethod", "oodFiltering")).length,
      rareEvent: physical.filter((d) => hasAny(d.a, "deriskMethod", "rareEventTesting")).length,
      physicalTotal: physical.length,
    },
    weaknesses,
    opportunities,
  };
}
