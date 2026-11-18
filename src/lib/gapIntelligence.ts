// Standards gap intelligence: builds and queries the consolidated gap
// register from published use cases.
//
// Consolidation is deterministic and reviewable:
//   1. Group published use cases by the gap category each submitter named
//      as MOST critical (structured answer — strong evidence).
//   2. Within a category, cluster the "what specifically is missing"
//      statements by embedding similarity (greedy, fixed order, fixed
//      threshold), so differently worded descriptions of the same need end
//      up together while distinct needs in the same category stay apart.
//      Each cluster's medoid statement becomes the gap description.
//   3. Use cases that merely LIST the category among their gaps are attached
//      to the closest cluster as weaker "category" evidence when similar.
//   4. Clusters are matched to existing register rows by evidence overlap,
//      so human review status, overrides and roadmap decisions survive a
//      rebuild. Nothing is ever merged automatically across categories;
//      cross-cluster similarity is only *suggested* for review.
//
// Nothing here is AI-generated except the cached statement embeddings,
// which are only used for similarity.

import type { StandardsGap, StandardsGapUseCase, UseCase } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cosineSimilarity, embedText } from "@/lib/embeddings";
import { answerKeys, getQuestion, optionLabel, type Answers } from "@/lib/formDefinition";
import { parseAnswers } from "@/lib/serialize";
import { PUBLISHED_WHERE } from "@/lib/useCaseWorkflow";
import { STANDARDS_BY_KEY, reportedStandards } from "@/lib/standardsCatalog";
import type { GapAggregates } from "@/lib/prioritization";
import { logAudit } from "@/lib/audit";

export const CLUSTER_THRESHOLD = 0.5; // cosine similarity to the cluster medoid
export const CATEGORY_LINK_THRESHOLD = 0.45;
export const RELATED_THRESHOLD = 0.45;

type Doc = { id: string; title: string; a: Answers; emb: number[] | null; critical: string; categories: string[] };

function keysOf(a: Answers, qid: string): string[] {
  const q = getQuestion(qid);
  return q ? answerKeys(q, a[qid]) : [];
}

export function categoryLabel(key: string): string {
  return optionLabel("gapCategories", key);
}

async function loadDocs(): Promise<Doc[]> {
  const rows = await prisma.useCase.findMany({ where: PUBLISHED_WHERE, orderBy: { id: "asc" } });
  const docs: Doc[] = [];
  for (const r of rows) {
    const a = parseAnswers(r.answers);
    const text = typeof a.gapDetail === "string" ? a.gapDetail.trim() : "";
    let emb: number[] | null = r.gapEmbedding ? (JSON.parse(r.gapEmbedding) as number[]) : null;
    if (!emb && text) {
      try {
        emb = await embedText(text);
        await prisma.useCase.update({ where: { id: r.id }, data: { gapEmbedding: JSON.stringify(emb) } });
      } catch (err) {
        console.error("gap embedding failed for", r.id, err);
      }
    }
    docs.push({ id: r.id, title: r.title, a, emb, critical: keysOf(a, "criticalGap")[0] ?? "", categories: keysOf(a, "gapCategories") });
  }
  return docs;
}

type Cluster = { category: string; members: Doc[]; medoid: Doc; categoryOnly: { doc: Doc; sim: number }[] };

/** Greedy, order-stable clustering within one category. Exported for tests. */
export function clusterStatements(docs: Doc[], threshold = CLUSTER_THRESHOLD): { members: Doc[]; medoid: Doc }[] {
  const sorted = [...docs].sort((x, y) => x.id.localeCompare(y.id));
  const clusters: { members: Doc[]; medoid: Doc }[] = [];
  for (const d of sorted) {
    let best: { c: (typeof clusters)[number]; sim: number } | null = null;
    for (const c of clusters) {
      if (!d.emb || !c.medoid.emb) continue;
      const sim = cosineSimilarity(d.emb, c.medoid.emb);
      if (sim >= threshold && (!best || sim > best.sim)) best = { c, sim };
    }
    if (best) best.c.members.push(d);
    else clusters.push({ members: [d], medoid: d });
  }
  // Recompute medoids (member with the highest mean similarity to the others).
  for (const c of clusters) {
    if (c.members.length < 3) continue;
    let bestDoc = c.medoid;
    let bestMean = -1;
    for (const m of c.members) {
      if (!m.emb) continue;
      const mean = c.members.filter((o) => o !== m && o.emb).reduce((s, o) => s + cosineSimilarity(m.emb!, o.emb!), 0) / Math.max(1, c.members.length - 1);
      if (mean > bestMean || (mean === bestMean && m.id < bestDoc.id)) {
        bestMean = mean;
        bestDoc = m;
      }
    }
    c.medoid = bestDoc;
  }
  return clusters.sort((x, y) => y.members.length - x.members.length || x.medoid.id.localeCompare(y.medoid.id));
}

function topKey(docs: Doc[], qid: string): string | null {
  const counts = new Map<string, number>();
  for (const d of docs) for (const k of keysOf(d.a, qid)) counts.set(k, (counts.get(k) ?? 0) + 1);
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return best ? best[0] : null;
}

export function computeAggregates(members: Doc[], categoryOnly: Doc[], category: string, repo: { maxSupport: number; sectors: number; aiTypes: number }, sims: number[]): GapAggregates {
  const count = (qid: string) => {
    const out: Record<string, number> = {};
    for (const d of members) for (const k of keysOf(d.a, qid)) out[k] = (out[k] ?? 0) + 1;
    return out;
  };
  const distinct = (qid: string) => [...new Set(members.flatMap((d) => keysOf(d.a, qid)))].sort();
  const tf = { near: 0, mid: 0, long: 0 };
  for (const d of members) {
    const explicit = typeof d.a.gapTimeframe === "string" ? d.a.gapTimeframe : "";
    let t = explicit;
    if (!t) {
      const rp = (d.a.roadmapPriorities as { timeframe?: Record<string, string> } | undefined)?.timeframe ?? {};
      const c: Record<string, number> = { near: 0, mid: 0, long: 0 };
      for (const v of Object.values(rp)) if (v in c) c[v]++;
      t = Object.entries(c).sort((x, y) => y[1] - x[1])[0]?.[1] ? Object.entries(c).sort((x, y) => y[1] - x[1])[0][0] : "";
    }
    if (t === "near" || t === "mid" || t === "long") tf[t]++;
  }
  const addressing = members.filter((d) => reportedStandards(d.a).some((k) => STANDARDS_BY_KEY.get(k)?.addresses?.includes(category))).length;
  return {
    supportCount: members.length,
    categoryCount: categoryOnly.length,
    maxSupportInRegister: repo.maxSupport,
    sectors: distinct("businessSector"),
    functions: distinct("subDomain"),
    aiTypes: distinct("aiTechnologyType"),
    sectorsInRepository: repo.sectors,
    aiTypesInRepository: repo.aiTypes,
    maturity: count("maturity"),
    outcomes: count("outcomeClassification"),
    safetyCritical: members.filter((d) => d.a.safetyCritical === "yes").length,
    severity: count("severity"),
    barriers: count("barriersToScale"),
    timeframes: tf,
    quantified: members.filter((d) => Object.values((d.a.quantifiedBenefit as { percent?: Record<string, number | null> })?.percent ?? {}).some((v) => typeof v === "number")).length,
    paybackKnown: members.filter((d) => ["under6mo", "6to18mo", "over18mo"].includes(String(d.a.paybackPeriod))).length,
    investmentHigh: members.filter((d) => ["250kTo1m", "over1m"].includes(String(d.a.investment))).length,
    transferabilityHigh: members.filter((d) => d.a.transferability === "high").length,
    transferabilityAnswered: members.filter((d) => !!d.a.transferability).length,
    standardsUsedAny: members.filter((d) => reportedStandards(d.a).length > 0).length,
    standardsAddressing: addressing,
    rdNeededNo: members.filter((d) => d.a.rdNeeded === "no").length,
    rdNeededYesMaybe: members.filter((d) => d.a.rdNeeded === "yes" || d.a.rdNeeded === "maybe").length,
    verifiedAny: members.filter((d) => keysOf(d.a, "verificationScope").some((k) => k !== "none")).length,
    meanConfidence: sims.length ? sims.reduce((s, x) => s + x, 0) / sims.length : 0,
  };
}

function jaccard(a: Set<string>, b: Set<string>): number {
  const inter = [...a].filter((x) => b.has(x)).length;
  const union = new Set([...a, ...b]).size;
  return union ? inter / union : 0;
}

export type RebuildSummary = { gaps: number; created: number; matched: number; removed: number; useCases: number };

/** Rebuilds the register from published use cases. Idempotent. */
export async function rebuildGapRegister(userId: string | null): Promise<RebuildSummary> {
  const docs = await loadDocs();
  const withCritical = docs.filter((d) => d.critical);
  const byCategory = new Map<string, Doc[]>();
  for (const d of withCritical) byCategory.set(d.critical, [...(byCategory.get(d.critical) ?? []), d]);

  const clusters: Cluster[] = [];
  for (const [category, members] of [...byCategory.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    for (const c of clusterStatements(members)) {
      const categoryOnly = docs
        .filter((d) => d.critical !== category && d.categories.includes(category) && d.emb && c.medoid.emb)
        .map((d) => ({ doc: d, sim: cosineSimilarity(d.emb!, c.medoid.emb!) }))
        .filter((x) => x.sim >= CATEGORY_LINK_THRESHOLD);
      clusters.push({ category, members: c.members, medoid: c.medoid, categoryOnly });
    }
  }
  // A category-only doc attaches to at most one cluster (its best).
  const bestFor = new Map<string, { cluster: Cluster; sim: number }>();
  for (const c of clusters) for (const x of c.categoryOnly) {
    const cur = bestFor.get(x.doc.id);
    if (!cur || x.sim > cur.sim) bestFor.set(x.doc.id, { cluster: c, sim: x.sim });
  }
  for (const c of clusters) c.categoryOnly = c.categoryOnly.filter((x) => bestFor.get(x.doc.id)?.cluster === c);

  const repo = {
    maxSupport: Math.max(1, ...clusters.map((c) => c.members.length)),
    sectors: new Set(docs.flatMap((d) => keysOf(d.a, "businessSector"))).size,
    aiTypes: new Set(docs.flatMap((d) => keysOf(d.a, "aiTechnologyType"))).size,
  };

  const existing = await prisma.standardsGap.findMany({ include: { useCases: true } });
  const existingSets = existing.map((g) => ({ g, ids: new Set(g.useCases.filter((u) => u.source === "critical").map((u) => u.useCaseId)) }));
  const usedExisting = new Set<string>();
  let created = 0;
  let matched = 0;
  const titleSeen = new Map<string, number>();

  // Sort clusters by category then size for stable keys.
  const perCategoryIndex = new Map<string, number>();
  for (const c of clusters) {
    const idx = (perCategoryIndex.get(c.category) ?? 0) + 1;
    perCategoryIndex.set(c.category, idx);
    const key = `${c.category}#${idx}`;
    const fn = topKey(c.members, "subDomain");
    const ai = topKey(c.members, "aiTechnologyType");
    let title = `${categoryLabel(c.category)} — ${fn ? optionLabel("subDomain", fn) : "cross-function"}${ai ? ` (${optionLabel("aiTechnologyType", ai)})` : ""}`;
    const n = (titleSeen.get(title) ?? 0) + 1;
    titleSeen.set(title, n);
    if (n > 1) title += ` #${n}`;
    const sims = c.members.map((m) => (m.emb && c.medoid.emb ? cosineSimilarity(m.emb, c.medoid.emb) : 0));
    const aggregates: GapAggregates & { medoidUseCaseId: string } = { ...computeAggregates(c.members, c.categoryOnly.map((x) => x.doc), c.category, repo, sims), medoidUseCaseId: c.medoid.id };
    const description = typeof c.medoid.a.gapDetail === "string" ? c.medoid.a.gapDetail : "";

    const memberIds = new Set(c.members.map((m) => m.id));
    const match = existingSets
      .filter((e) => !usedExisting.has(e.g.id) && e.g.category === c.category)
      .map((e) => ({ e, j: jaccard(e.ids, memberIds) }))
      .filter((x) => x.j >= 0.5)
      .sort((a, b) => b.j - a.j)[0];

    const links = [
      ...c.members.map((m, i) => ({ useCaseId: m.id, source: "critical", confidence: Math.round(sims[i] * 1000) / 1000 })),
      ...c.categoryOnly.map((x) => ({ useCaseId: x.doc.id, source: "category", confidence: Math.round(x.sim * 1000) / 1000 })),
    ];

    if (match) {
      usedExisting.add(match.e.g.id);
      matched++;
      const reviewed = match.e.g.status !== "candidate";
      await prisma.$transaction([
        prisma.standardsGap.update({
          where: { id: match.e.g.id },
          data: { key, aggregates: JSON.stringify(aggregates), ...(reviewed ? {} : { title, description }) },
        }),
        prisma.standardsGapUseCase.deleteMany({ where: { gapId: match.e.g.id, source: { not: "manual" } } }),
        prisma.standardsGapUseCase.createMany({ data: links.map((l) => ({ gapId: match.e.g.id, ...l })) }),
      ]);
    } else {
      created++;
      const row = await prisma.standardsGap.upsert({
        where: { key },
        update: { title, description, category: c.category, aggregates: JSON.stringify(aggregates) },
        create: { key, title, description, category: c.category, aggregates: JSON.stringify(aggregates) },
      });
      usedExisting.add(row.id);
      await prisma.$transaction([
        prisma.standardsGapUseCase.deleteMany({ where: { gapId: row.id, source: { not: "manual" } } }),
        prisma.standardsGapUseCase.createMany({ data: links.map((l) => ({ gapId: row.id, ...l })) }),
      ]);
    }
  }

  // Unmatched candidates disappear; reviewed rows are kept with zero support.
  const stale = existing.filter((g) => !usedExisting.has(g.id));
  let removed = 0;
  for (const g of stale) {
    if (g.status === "candidate") {
      await prisma.standardsGap.delete({ where: { id: g.id } });
      removed++;
    } else {
      const agg = JSON.parse(g.aggregates || "{}");
      await prisma.standardsGap.update({ where: { id: g.id }, data: { aggregates: JSON.stringify({ ...agg, supportCount: 0, categoryCount: 0 }) } });
      await prisma.standardsGapUseCase.deleteMany({ where: { gapId: g.id, source: { not: "manual" } } });
    }
  }

  const summary = { gaps: clusters.length, created, matched, removed, useCases: docs.length };
  await logAudit(userId, "gaps.rebuild", null, summary);
  return summary;
}

export type GapWithEvidence = StandardsGap & {
  aggregatesParsed: GapAggregates & { medoidUseCaseId?: string };
  useCases: (StandardsGapUseCase & { useCase: Pick<UseCase, "id" | "title" | "summary" | "answers"> })[];
};

export async function getGap(id: string): Promise<GapWithEvidence | null> {
  const g = await prisma.standardsGap.findUnique({
    where: { id },
    include: { useCases: { include: { useCase: { select: { id: true, title: true, summary: true, answers: true } } }, orderBy: [{ source: "asc" }, { confidence: "desc" }] } },
  });
  if (!g) return null;
  return { ...g, aggregatesParsed: JSON.parse(g.aggregates || "{}") };
}

export async function listGaps(): Promise<(StandardsGap & { aggregatesParsed: GapAggregates & { medoidUseCaseId?: string }; evidenceCount: number })[]> {
  const rows = await prisma.standardsGap.findMany({ include: { _count: { select: { useCases: true } } }, orderBy: [{ category: "asc" }, { key: "asc" }] });
  return rows.map((r) => ({ ...r, aggregatesParsed: JSON.parse(r.aggregates || "{}"), evidenceCount: r._count.useCases }));
}

/** Gaps whose medoid statements are similar to this gap's — suggestions
 *  for human review, never merged automatically. */
export async function relatedGaps(gapId: string): Promise<{ id: string; title: string; category: string; similarity: number }[]> {
  const all = await prisma.standardsGap.findMany({ where: { status: { not: "merged" } } });
  const me = all.find((g) => g.id === gapId);
  if (!me) return [];
  const medoidIds = all.map((g) => (JSON.parse(g.aggregates || "{}") as { medoidUseCaseId?: string }).medoidUseCaseId).filter((x): x is string => !!x);
  const rows = await prisma.useCase.findMany({ where: { id: { in: medoidIds } }, select: { id: true, gapEmbedding: true } });
  const emb = new Map(rows.filter((r) => r.gapEmbedding).map((r) => [r.id, JSON.parse(r.gapEmbedding!) as number[]]));
  const mine = emb.get((JSON.parse(me.aggregates || "{}") as { medoidUseCaseId?: string }).medoidUseCaseId ?? "");
  if (!mine) return [];
  return all
    .filter((g) => g.id !== gapId)
    .map((g) => {
      const e = emb.get((JSON.parse(g.aggregates || "{}") as { medoidUseCaseId?: string }).medoidUseCaseId ?? "");
      return { id: g.id, title: g.title, category: g.category, similarity: e ? Math.round(cosineSimilarity(mine, e) * 1000) / 1000 : 0 };
    })
    .filter((x) => x.similarity >= RELATED_THRESHOLD)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 8);
}
