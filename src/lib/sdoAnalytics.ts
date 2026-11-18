// Deterministic aggregations for the SDO overview, standards landscape and
// roadmap pages. Everything is a count over published use cases (optionally
// narrowed by the same facet filters Browse uses), and every row carries
// the filter that reproduces its set of use cases, so each number can be
// drilled down to its evidence.

import { prisma } from "@/lib/prisma";
import { answerKeys, getQuestion, optionLabel, type Answers } from "@/lib/formDefinition";
import { parseAnswers } from "@/lib/serialize";
import { buildUseCaseWhere, type FilterState } from "@/lib/queryFilters";
import { PUBLISHED_WHERE } from "@/lib/useCaseWorkflow";
import { STANDARDS, STANDARDS_BY_KEY, mentionsStandard, reportedStandards } from "@/lib/standardsCatalog";

export type Row = { key: string; label: string; count: number; filter?: Record<string, string | string[]> };
export type CrossTab = { rows: { key: string; label: string }[]; cols: { key: string; label: string }[]; cells: number[][] };

export type Doc = { id: string; title: string; a: Answers };

export async function loadDocs(filters: FilterState = {}): Promise<Doc[]> {
  const rows = await prisma.useCase.findMany({ where: { AND: [...buildUseCaseWhere(filters).AND, PUBLISHED_WHERE] }, select: { id: true, title: true, answers: true }, orderBy: { id: "asc" } });
  return rows.map((r) => ({ id: r.id, title: r.title, a: parseAnswers(r.answers) }));
}

function keysOf(a: Answers, qid: string): string[] {
  const q = getQuestion(qid);
  return q ? answerKeys(q, a[qid]) : [];
}

export function tally(docs: Doc[], qid: string, opts: { includeZero?: boolean; limit?: number } = {}): Row[] {
  const q = getQuestion(qid);
  const counts = new Map<string, number>();
  for (const d of docs) for (const k of keysOf(d.a, qid)) counts.set(k, (counts.get(k) ?? 0) + 1);
  const keys = opts.includeZero ? [...new Set([...(q?.options ?? []).map((o) => o.key), ...counts.keys()])] : [...counts.keys()];
  const rows = keys
    .map((k) => ({ key: k, label: optionLabel(qid, k), count: counts.get(k) ?? 0, filter: { [qid]: k } }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  return opts.limit ? rows.slice(0, opts.limit) : rows;
}

export type Overview = {
  total: number;
  landscape: Record<string, Row[]>;
  standards: {
    top: Row[];
    byFunction: CrossTab;
    byAiType: CrossTab;
    byMaturity: CrossTab;
    insufficient: Row[]; // used AND named in the shortfall text
    gapsWithStandard: { standard: string; label: string; gaps: Row[] }[];
    noneReported: number;
  };
  gaps: {
    categories: Row[];
    critical: Row[];
    priority: Row[];
    roadmap: CrossTab; // area × timeframe
    crossSector: { key: string; label: string; sectors: number; count: number }[];
    crossAi: { key: string; label: string; aiTypes: number; count: number }[];
    inDifficultDeployments: Row[]; // critical gaps among non-success / paused
  };
  adoption: {
    barriers: Row[];
    payback: Row[];
    investment: Row[];
    benefitMedians: { key: string; label: string; n: number; median: number | null }[];
    dataChallenges: Row[];
    verificationScope: Row[];
    monitoringCadence: Row[];
    failureManagement: Row[];
    vvuq: { physical: number; vvuq: number; virtualCommissioning: number; syntheticData: number };
    safety: { critical: number; severity: Row[]; trainingRequired: number };
    outcomes: Row[];
  };
};

export async function computeOverview(filters: FilterState = {}): Promise<Overview> {
  const docs = await loadDocs(filters);
  const total = docs.length;
  const standardQids = ["standardsUsed", "functionalSafetyStandards", "coordinationProtocol"];

  // Standards: merge the three questions that name standards.
  const stdCounts = new Map<string, number>();
  const insufficient = new Map<string, number>();
  const gapsPerStd = new Map<string, Map<string, number>>();
  let noneReported = 0;
  for (const d of docs) {
    const used = reportedStandards(d.a);
    if (used.length === 0) noneReported++;
    const shortfall = typeof d.a.standardsShortfall === "string" ? d.a.standardsShortfall : "";
    for (const k of used) {
      stdCounts.set(k, (stdCounts.get(k) ?? 0) + 1);
      const rec = STANDARDS_BY_KEY.get(k);
      if (mentionsStandard(shortfall, rec ?? k)) insufficient.set(k, (insufficient.get(k) ?? 0) + 1);
      const m = gapsPerStd.get(k) ?? new Map<string, number>();
      for (const g of keysOf(d.a, "gapCategories")) m.set(g, (m.get(g) ?? 0) + 1);
      gapsPerStd.set(k, m);
    }
  }
  const stdLabel = (k: string) => STANDARDS_BY_KEY.get(k)?.name ?? optionLabel("standardsUsed", k);
  const top = [...stdCounts.entries()].map(([k, c]) => ({ key: k, label: stdLabel(k), count: c, filter: { standardsUsed: k } })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const topKeys = top.slice(0, 10).map((r) => r.key);
  const stdDocsView = docs.map((d) => ({ ...d, a: { ...d.a, _std: reportedStandards(d.a) } }));
  const stdTab = (colQ: string, colKeys: string[]): CrossTab => {
    const cells = topKeys.map(() => colKeys.map(() => 0));
    for (const d of stdDocsView) {
      const used = d.a._std as string[];
      const cols = keysOf(d.a, colQ);
      used.forEach((s) => {
        const ri = topKeys.indexOf(s);
        if (ri < 0) return;
        cols.forEach((c) => {
          const ci = colKeys.indexOf(c);
          if (ci >= 0) cells[ri][ci]++;
        });
      });
    }
    return { rows: topKeys.map((k) => ({ key: k, label: stdLabel(k) })), cols: colKeys.map((k) => ({ key: k, label: optionLabel(colQ, k) })), cells };
  };
  const fnKeys = (getQuestion("subDomain")!.options ?? []).map((o) => o.key);
  const aiKeys = (getQuestion("aiTechnologyType")!.options ?? []).map((o) => o.key);
  const matKeys = (getQuestion("maturity")!.options ?? []).map((o) => o.key);
  void standardQids;

  // Gaps
  const critical = tally(docs, "criticalGap", { includeZero: true });
  const bySectorPerGap = new Map<string, Set<string>>();
  const byAiPerGap = new Map<string, Set<string>>();
  for (const d of docs) {
    const g = keysOf(d.a, "criticalGap")[0];
    if (!g) continue;
    bySectorPerGap.set(g, new Set([...(bySectorPerGap.get(g) ?? []), ...keysOf(d.a, "businessSector")]));
    byAiPerGap.set(g, new Set([...(byAiPerGap.get(g) ?? []), ...keysOf(d.a, "aiTechnologyType")]));
  }
  const difficult = docs.filter((d) => ["partialSuccess", "inconclusive", "unsuccessful"].includes(String(d.a.outcomeClassification)) || d.a.maturity === "pausedDiscontinued");
  const rq = getQuestion("roadmapPriorities")!;
  const roadmap: CrossTab = {
    rows: (rq.rows ?? []).map((r) => ({ key: r.key, label: r.label })),
    cols: (rq.columns ?? []).map((c) => ({ key: c.key, label: c.label })),
    cells: (rq.rows ?? []).map((r) => (rq.columns ?? []).map((c) => docs.filter((d) => ((d.a.roadmapPriorities as { timeframe?: Record<string, string> })?.timeframe ?? {})[r.key] === c.key).length)),
  };

  // Benefits
  const bq = getQuestion("quantifiedBenefit")!;
  const benefitMedians = (bq.benefits ?? [])
    .filter((b) => b.key !== "notYetMeasured")
    .map((b) => {
      const vals = docs.map((d) => (d.a.quantifiedBenefit as { percent?: Record<string, number | null> })?.percent?.[b.key]).filter((v): v is number => typeof v === "number").sort((x, y) => x - y);
      const median = vals.length ? (vals.length % 2 ? vals[(vals.length - 1) / 2] : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2) : null;
      return { key: b.key, label: b.label, n: vals.length, median };
    });
  const physical = docs.filter((d) => keysOf(d.a, "aiTechnologyType").includes("physicalAi"));

  return {
    total,
    landscape: {
      businessSector: tally(docs, "businessSector"),
      subDomain: tally(docs, "subDomain", { includeZero: true }),
      aiTechnologyType: tally(docs, "aiTechnologyType", { includeZero: true }),
      isa95Level: tally(docs, "isa95Level", { includeZero: true }),
      maturity: tally(docs, "maturity", { includeZero: true }),
      outcomeClassification: tally(docs, "outcomeClassification", { includeZero: true }),
      rolloutScale: tally(docs, "rolloutScale", { includeZero: true }),
      processType: tally(docs, "processType", { includeZero: true }),
      taskSpecificMlTypes: tally(docs, "taskSpecificMlTypes"),
      foundationModelTypes: tally(docs, "foundationModelTypes"),
      knowledgePhysicsTypes: tally(docs, "knowledgePhysicsTypes"),
    },
    standards: {
      top,
      byFunction: stdTab("subDomain", fnKeys),
      byAiType: stdTab("aiTechnologyType", aiKeys),
      byMaturity: stdTab("maturity", matKeys),
      insufficient: [...insufficient.entries()].map(([k, c]) => ({ key: k, label: stdLabel(k), count: c, filter: { standardsUsed: k } })).sort((a, b) => b.count - a.count),
      gapsWithStandard: topKeys.slice(0, 8).map((k) => ({
        standard: k,
        label: stdLabel(k),
        gaps: [...(gapsPerStd.get(k) ?? new Map()).entries()].map(([g, c]) => ({ key: g, label: optionLabel("gapCategories", g), count: c })).sort((a, b) => b.count - a.count).slice(0, 4),
      })),
      noneReported,
    },
    gaps: {
      categories: tally(docs, "gapCategories", { includeZero: true }),
      critical,
      priority: tally(docs, "priorityOpportunity", { includeZero: true }),
      roadmap,
      crossSector: critical.filter((r) => r.count > 0).map((r) => ({ key: r.key, label: r.label, sectors: bySectorPerGap.get(r.key)?.size ?? 0, count: r.count })).sort((a, b) => b.sectors - a.sectors || b.count - a.count),
      crossAi: critical.filter((r) => r.count > 0).map((r) => ({ key: r.key, label: r.label, aiTypes: byAiPerGap.get(r.key)?.size ?? 0, count: r.count })).sort((a, b) => b.aiTypes - a.aiTypes || b.count - a.count),
      inDifficultDeployments: tally(difficult, "criticalGap"),
    },
    adoption: {
      barriers: tally(docs, "barriersToScale", { includeZero: true }),
      payback: tally(docs, "paybackPeriod", { includeZero: true }),
      investment: tally(docs, "investment", { includeZero: true }),
      benefitMedians,
      dataChallenges: tally(docs, "dataInteropChallenges", { includeZero: true }),
      verificationScope: tally(docs, "verificationScope", { includeZero: true }),
      monitoringCadence: tally(docs, "monitoringCadence", { includeZero: true }),
      failureManagement: tally(docs, "failureManagement", { includeZero: true }),
      vvuq: {
        physical: physical.length,
        vvuq: physical.filter((d) => keysOf(d.a, "deriskMethod").includes("vvuq")).length,
        virtualCommissioning: physical.filter((d) => keysOf(d.a, "deriskMethod").includes("virtualCommissioning")).length,
        syntheticData: physical.filter((d) => keysOf(d.a, "deriskMethod").includes("syntheticData")).length,
      },
      safety: {
        critical: docs.filter((d) => d.a.safetyCritical === "yes").length,
        severity: tally(docs, "severity", { includeZero: true }),
        trainingRequired: docs.filter((d) => d.a.operatorTrainingRequired === "yes").length,
      },
      outcomes: tally(docs, "outcomeClassification", { includeZero: true }),
    },
  };
}

/** Standards landscape detail: every catalog standard with usage counts. */
export async function standardsLandscape(filters: FilterState = {}) {
  const docs = await loadDocs(filters);
  const counts = new Map<string, { used: number; insufficient: number; sectors: Set<string>; functions: Set<string>; aiTypes: Set<string> }>();
  for (const d of docs) {
    const shortfall = typeof d.a.standardsShortfall === "string" ? d.a.standardsShortfall : "";
    for (const k of reportedStandards(d.a)) {
      const cur = counts.get(k) ?? { used: 0, insufficient: 0, sectors: new Set(), functions: new Set(), aiTypes: new Set() };
      cur.used++;
      const rec = STANDARDS_BY_KEY.get(k);
      if (mentionsStandard(shortfall, rec ?? k)) cur.insufficient++;
      keysOf(d.a, "businessSector").forEach((s) => cur.sectors.add(s));
      keysOf(d.a, "subDomain").forEach((s) => cur.functions.add(s));
      keysOf(d.a, "aiTechnologyType").forEach((s) => cur.aiTypes.add(s));
      counts.set(k, cur);
    }
  }
  const catalog = STANDARDS.map((s) => ({
    key: s.key,
    name: s.name,
    organization: s.organization,
    committee: s.committee ?? null,
    domain: s.domain,
    covers: s.covers,
    addresses: s.addresses ?? [],
    overlaps: s.overlaps ?? [],
    complements: s.complements ?? [],
    used: counts.get(s.key)?.used ?? 0,
    insufficient: counts.get(s.key)?.insufficient ?? 0,
    sectors: counts.get(s.key)?.sectors.size ?? 0,
    functions: counts.get(s.key)?.functions.size ?? 0,
    aiTypes: counts.get(s.key)?.aiTypes.size ?? 0,
    inCatalog: true,
  }));
  const freeText = [...counts.entries()].filter(([k]) => !STANDARDS_BY_KEY.has(k)).map(([k, c]) => ({
    key: k, name: k, organization: "Submitter free text", committee: null, domain: "web", covers: "", addresses: [], overlaps: [], complements: [],
    used: c.used, insufficient: c.insufficient, sectors: c.sectors.size, functions: c.functions.size, aiTypes: c.aiTypes.size, inCatalog: false,
  }));
  return { total: docs.length, standards: [...catalog, ...freeText].sort((a, b) => b.used - a.used || a.name.localeCompare(b.name)) };
}
