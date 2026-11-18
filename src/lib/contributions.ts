// Technical standards-development support: turns a consolidated gap plus
// its evidence into a structured technical evidence package.
//
// The package has two kinds of sections, always labelled:
//   evidence — computed or quoted verbatim from the supporting use cases
//              (counts, standards used, submitters' own words)
//   draft    — AI-assisted text (problem statement, proposed scope, draft
//              requirements, metrics, test methods, V&V/UQ/safety notes,
//              assumptions, insufficient-evidence flags). Every draft item
//              cites use-case refs; nothing in it is an approved position.
// Provenance (provider, model, prompt version) is stored with the package.

import type { GapWithEvidence } from "@/lib/gapIntelligence";
import { categoryLabel } from "@/lib/gapIntelligence";
import { answerKeys, getQuestion, optionLabel, type Answers } from "@/lib/formDefinition";
import { parseAnswers } from "@/lib/serialize";
import { STANDARDS, STANDARDS_BY_KEY, reportedStandards } from "@/lib/standardsCatalog";
import { generateStructured, LlmUnavailableError } from "@/lib/llm";

export const PACKAGE_PROMPT_VERSION = "pkg-v2";

export type Quote = { ref: string; useCaseId: string; title: string; text: string };

export type TechnicalPackage = {
  generatedAt: string;
  promptVersion: string;
  gap: { id: string; title: string; category: string; categoryLabel: string; status: string };
  evidence: {
    useCases: { ref: string; id: string; title: string; summary: string; source: string; confidence: number; maturity: string; outcome: string; sectors: string[]; aiTypes: string[]; safetyCritical: boolean }[];
    affectedIndustries: { label: string; count: number }[];
    manufacturingFunctions: { label: string; count: number }[];
    aiTechnologies: { label: string; count: number }[];
    existingStandards: { key: string; name: string; organization: string; committee: string | null; usedBy: number; addressesCategory: boolean }[];
    limitations: Quote[];
    workarounds: Quote[];
    gapStatements: Quote[];
    recommendations: Quote[];
    rdNeeds: Quote[];
    urgency: { near: number; mid: number; long: number };
    safety: { critical: number; severe: number };
    economic: { quantified: number; investmentHigh: number };
    suggestedOrganizations: string[];
    submitterSuggestedOrganizations: Quote[];
  };
  draft: DraftSections | null;
  draftError: string | null;
  provenance: { provider: string; model: string } | null;
  /** Package this one was regenerated from, when reviewer feedback guided the draft. */
  revisionOf: string | null;
};

export type DraftSections = {
  problemStatement: string;
  manufacturingContext: string;
  proposedOpportunity: string;
  potentialScope: string;
  technicalRequirements: { statement: string; rationale: string; refs: string[] }[];
  interfacesAndData: string;
  performanceMetrics: { metric: string; definition: string; refs: string[] }[];
  testMethods: { method: string; description: string; refs: string[] }[];
  verificationValidation: string;
  uncertaintyQuantification: string;
  safetyAndRisk: string;
  researchNeeds: { need: string; refs: string[] }[];
  suggestedTimeframe: string;
  assumptions: string[];
  insufficientEvidence: string[];
  committeeBriefing: string;
};

const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    problemStatement: { type: "string", description: "Factual statement of the standards gap as evidenced; 2-4 sentences; cite use-case refs like UC-3." },
    manufacturingContext: { type: "string", description: "Where in manufacturing this arises (functions, process types, ISA-95 levels), from the evidence." },
    proposedOpportunity: { type: "string", description: "What a future standard, guideline or measurement method could cover. Clearly a proposal." },
    potentialScope: { type: "string", description: "Candidate scope statement: what is in and out of scope." },
    technicalRequirements: { type: "array", items: { type: "object", properties: { statement: { type: "string", description: "Draft requirement using 'should' (not 'shall'): it is a proposal for discussion." }, rationale: { type: "string" }, refs: { type: "array", items: { type: "string" } } }, required: ["statement", "rationale", "refs"] } },
    interfacesAndData: { type: "string" },
    performanceMetrics: { type: "array", items: { type: "object", properties: { metric: { type: "string" }, definition: { type: "string" }, refs: { type: "array", items: { type: "string" } } }, required: ["metric", "definition", "refs"] } },
    testMethods: { type: "array", items: { type: "object", properties: { method: { type: "string" }, description: { type: "string" }, refs: { type: "array", items: { type: "string" } } }, required: ["method", "description", "refs"] } },
    verificationValidation: { type: "string" },
    uncertaintyQuantification: { type: "string" },
    safetyAndRisk: { type: "string" },
    researchNeeds: { type: "array", items: { type: "object", properties: { need: { type: "string" }, refs: { type: "array", items: { type: "string" } } }, required: ["need", "refs"] } },
    suggestedTimeframe: { type: "string" },
    assumptions: { type: "array", items: { type: "string" }, description: "Assumptions you had to make because the evidence does not say." },
    insufficientEvidence: { type: "array", items: { type: "string" }, description: "Aspects where the supporting use cases do not provide enough evidence." },
    committeeBriefing: { type: "string", description: "A 150-250 word briefing a technical committee chair could read aloud." },
  },
  required: ["problemStatement", "manufacturingContext", "proposedOpportunity", "potentialScope", "technicalRequirements", "interfacesAndData", "performanceMetrics", "testMethods", "verificationValidation", "uncertaintyQuantification", "safetyAndRisk", "researchNeeds", "suggestedTimeframe", "assumptions", "insufficientEvidence", "committeeBriefing"],
};

function isDraft(x: unknown): x is DraftSections {
  if (!x || typeof x !== "object") return false;
  const d = x as Record<string, unknown>;
  return typeof d.problemStatement === "string" && Array.isArray(d.technicalRequirements) && Array.isArray(d.assumptions) && typeof d.committeeBriefing === "string";
}

type EvidenceItem = { ref: string; id: string; title: string; summary: string; source: string; confidence: number; a: Answers };

function quotes(items: EvidenceItem[], field: string, max = 8): Quote[] {
  return items
    .map((i) => ({ ref: i.ref, useCaseId: i.id, title: i.title, text: typeof i.a[field] === "string" ? (i.a[field] as string).trim() : "" }))
    .filter((q) => q.text)
    .slice(0, max);
}

function countLabels(items: { a: Answers }[], qid: string): { label: string; count: number }[] {
  const q = getQuestion(qid);
  const counts = new Map<string, number>();
  for (const i of items) for (const k of q ? answerKeys(q, i.a[qid]) : []) counts.set(k, (counts.get(k) ?? 0) + 1);
  return [...counts.entries()].map(([k, c]) => ({ label: optionLabel(qid, k), count: c })).sort((a, b) => b.count - a.count);
}

export function buildEvidence(gap: GapWithEvidence): TechnicalPackage["evidence"] & { items: EvidenceItem[] } {
  const items = gap.useCases.map((l, i) => ({ ref: `UC-${i + 1}`, id: l.useCase.id, title: l.useCase.title, summary: l.useCase.summary, source: l.source, confidence: l.confidence, a: parseAnswers(l.useCase.answers) }));
  const stdUse = new Map<string, number>();
  for (const i of items) for (const k of reportedStandards(i.a)) stdUse.set(k, (stdUse.get(k) ?? 0) + 1);
  const addressing = STANDARDS.filter((s) => s.addresses?.includes(gap.category));
  const existingStandards = [...new Set([...stdUse.keys(), ...addressing.map((s) => s.key)])]
    .map((k) => {
      const s = STANDARDS_BY_KEY.get(k);
      return { key: k, name: s?.name ?? k, organization: s?.organization ?? "Submitter free text", committee: s?.committee ?? null, usedBy: stdUse.get(k) ?? 0, addressesCategory: !!s?.addresses?.includes(gap.category) };
    })
    .sort((a, b) => b.usedBy - a.usedBy || a.name.localeCompare(b.name));
  const agg = gap.aggregatesParsed;
  const orgs = [...new Set(addressing.map((s) => s.committee ?? s.organization))];
  return {
    items,
    useCases: items.map((i) => ({
      ref: i.ref, id: i.id, title: i.title, summary: i.summary, source: i.source, confidence: i.confidence,
      maturity: optionLabel("maturity", String(i.a.maturity ?? "")), outcome: optionLabel("outcomeClassification", String(i.a.outcomeClassification ?? "")),
      sectors: answerKeys(getQuestion("businessSector")!, i.a.businessSector).map((k) => optionLabel("businessSector", k)),
      aiTypes: answerKeys(getQuestion("aiTechnologyType")!, i.a.aiTechnologyType).map((k) => optionLabel("aiTechnologyType", k)),
      safetyCritical: i.a.safetyCritical === "yes",
    })),
    affectedIndustries: countLabels(items, "businessSector"),
    manufacturingFunctions: countLabels(items, "subDomain"),
    aiTechnologies: countLabels(items, "aiTechnologyType"),
    existingStandards,
    limitations: quotes(items, "standardsShortfall"),
    workarounds: [...quotes(items, "currentAlternative", 4), ...quotes(items, "informalPractices", 4)],
    gapStatements: quotes(items, "gapDetail", 10),
    recommendations: quotes(items, "recommendation", 6),
    rdNeeds: quotes(items, "rdDetail", 6),
    urgency: agg.timeframes ?? { near: 0, mid: 0, long: 0 },
    safety: { critical: agg.safetyCritical ?? 0, severe: (agg.severity?.severe ?? 0) + (agg.severity?.catastrophic ?? 0) },
    economic: { quantified: agg.quantified ?? 0, investmentHigh: agg.investmentHigh ?? 0 },
    suggestedOrganizations: orgs,
    submitterSuggestedOrganizations: quotes(items, "addressingOrganizations", 6),
  };
}

function draftPrompt(gap: GapWithEvidence, ev: ReturnType<typeof buildEvidence>, guidance = ""): string {
  const uc = ev.items
    .map((i) => {
      const lines = [
        `${i.ref}: ${i.title} [${i.source} evidence, similarity ${i.confidence}]`,
        `  summary: ${i.summary}`,
        `  functions: ${answerKeys(getQuestion("subDomain")!, i.a.subDomain).map((k) => optionLabel("subDomain", k)).join(", ")}; AI: ${answerKeys(getQuestion("aiTechnologyType")!, i.a.aiTechnologyType).map((k) => optionLabel("aiTechnologyType", k)).join(", ")}; ISA-95: ${answerKeys(getQuestion("isa95Level")!, i.a.isa95Level).join(", ")}; maturity: ${i.a.maturity}; outcome: ${i.a.outcomeClassification}; safety-critical: ${i.a.safetyCritical}`,
        `  standards used: ${reportedStandards(i.a).map((k) => STANDARDS_BY_KEY.get(k)?.name ?? k).join(", ") || "none"}`,
        `  where standards fell short: ${i.a.standardsShortfall ?? ""}`,
        `  what is missing: ${i.a.gapDetail ?? ""}`,
        i.a.currentAlternative ? `  current alternative: ${i.a.currentAlternative}` : "",
        i.a.recommendation ? `  submitter recommendation: ${i.a.recommendation}` : "",
        i.a.rdDetail ? `  R&D needed: ${i.a.rdDetail}` : "",
        i.a.riskMitigation ? `  risk mitigation: ${i.a.riskMitigation}` : "",
      ].filter(Boolean);
      return lines.join("\n");
    })
    .join("\n\n");

  return `You are drafting a technical evidence package for a standards development organization about ONE consolidated standards gap in AI for manufacturing. The gap and its evidence were derived from a use-case repository. Your output is a DRAFT for human review — it must never read as an approved position or as normative text.

Gap: ${gap.title}
Gap category: ${categoryLabel(gap.category)}
Representative statement (a submitter's own words): "${gap.description}"
Supporting use cases: ${ev.items.length} (${ev.items.filter((i) => i.source === "critical").length} name this category as their most critical gap)
Urgency votes: near-term ${ev.urgency.near}, mid-term ${ev.urgency.mid}, long-term ${ev.urgency.long}
Existing standards in use among them: ${ev.existingStandards.filter((s) => s.usedBy > 0).map((s) => `${s.name} (${s.usedBy})`).join(", ") || "none"}
Standards that partially address this category: ${ev.existingStandards.filter((s) => s.addressesCategory).map((s) => s.name).join(", ") || "none in catalog"}

Rules:
- Separate facts from proposals. Facts must cite use-case refs (UC-n). Proposals must be phrased as candidates ("could", "should be considered").
- Draft requirements use "should", never "shall"; they are discussion inputs, not approved requirements.
- Do not invent standards numbers, committees, outcomes, or figures not present in the evidence. If something is unknown, list it under assumptions or insufficientEvidence.
- Keep each text field to plain prose without markdown.

Evidence:

${uc}${guidance}`;
}

export type PackageGuidance = { revisionOf: string; text: string };

export async function buildTechnicalPackage(gap: GapWithEvidence, guidance?: PackageGuidance): Promise<TechnicalPackage> {
  const ev = buildEvidence(gap);
  const { items: _items, ...evidence } = ev;
  let draft: DraftSections | null = null;
  let draftError: string | null = null;
  let provenance: TechnicalPackage["provenance"] = null;
  try {
    const out = await generateStructured<DraftSections>({
      toolName: "submit_technical_package",
      description: "Submit the drafted sections of the technical evidence package.",
      schema: DRAFT_SCHEMA,
      prompt: draftPrompt(gap, ev, guidance?.text ?? ""),
      validate: isDraft,
      maxTokens: 8000,
    });
    draft = out.result;
    provenance = { provider: out.provider, model: out.model };
  } catch (err) {
    draftError = err instanceof LlmUnavailableError ? err.message : `Drafting failed: ${err instanceof Error ? err.message : String(err)}`;
  }
  return {
    generatedAt: new Date().toISOString(),
    promptVersion: PACKAGE_PROMPT_VERSION,
    gap: { id: gap.id, title: gap.title, category: gap.category, categoryLabel: categoryLabel(gap.category), status: gap.status },
    evidence,
    draft,
    draftError,
    provenance,
    revisionOf: guidance?.revisionOf ?? null,
  };
}
