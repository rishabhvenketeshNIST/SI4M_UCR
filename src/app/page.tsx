import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getQuestion, optionLabel } from "@/lib/formDefinition";
import { PUBLISHED_WHERE } from "@/lib/useCaseWorkflow";
import CategoryBarChart, { type BarDatum } from "@/components/charts/CategoryBarChart";
import UseCase3DPlot from "@/components/charts/UseCase3DPlot";
import type { Bubble3D, PlotAxes } from "@/components/charts/UseCase3DPlotInner";

export const dynamic = "force-dynamic";

// Short axis labels for the 3D plot; the full option label stays in the
// hover text. Keys are the form definition's option keys.
const SHORT: Record<string, Record<string, string>> = {
  subDomain: {
    designEngineering: "Design",
    processPlanning: "Planning",
    productionOperations: "Production",
    qualityControl: "Quality",
    maintenanceAssetMgmt: "Maintenance",
    supplyChainLogistics: "Supply chain",
    ehs: "EHS",
    complianceCertificationAudit: "Compliance",
    circularEconomy: "Circular",
  },
  aiTechnologyType: {
    taskSpecificMl: "Task ML",
    foundationModel: "Foundation",
    agenticAi: "Agentic",
    physicalAi: "Physical",
    knowledgePhysicsModel: "Knowledge",
  },
  isa95Level: { l0: "L0", l1: "L1", l2: "L2", l3: "L3", l4: "L4", l5: "L5" },
};

const PLOT_FIELDS = ["subDomain", "aiTechnologyType", "isa95Level"] as const;

export default async function HomePage() {
  const [total, sectorRows, plotFacets] = await Promise.all([
    prisma.useCase.count({ where: PUBLISHED_WHERE }),
    prisma.useCaseFacet.groupBy({
      by: ["value"],
      where: { fieldId: "businessSector", useCase: PUBLISHED_WHERE },
      _count: { _all: true },
    }),
    prisma.useCaseFacet.findMany({
      where: { fieldId: { in: [...PLOT_FIELDS] }, useCase: PUBLISHED_WHERE },
      select: { useCaseId: true, fieldId: true, value: true },
    }),
  ]);

  // Sector chart: canonical sectors always show (even at 0); free-text
  // "Other" answers show only when someone wrote one.
  const sectorQ = getQuestion("businessSector")!;
  const sectorCounts = new Map(sectorRows.map((r) => [r.value, r._count._all]));
  const sectorBarData: BarDatum[] = [
    ...(sectorQ.options ?? []).map((s) => ({ key: s.key, label: s.label, count: sectorCounts.get(s.key) ?? 0 })),
    ...[...sectorCounts.entries()].filter(([k]) => !sectorQ.options?.some((s) => s.key === k)).map(([k, count]) => ({ key: k, label: k, count })),
  ];

  // 3D co-occurrence: one bubble per (sub-domain, AI type, ISA-95 level)
  // combination a published use case actually has.
  const perUseCase = new Map<string, Record<string, Set<string>>>();
  const known = Object.fromEntries(PLOT_FIELDS.map((f) => [f, new Set((getQuestion(f)!.options ?? []).map((o) => o.key))]));
  for (const f of plotFacets) {
    if (!known[f.fieldId].has(f.value)) continue; // canonical keys only on a fixed axis
    const entry = perUseCase.get(f.useCaseId) ?? { subDomain: new Set(), aiTechnologyType: new Set(), isa95Level: new Set() };
    entry[f.fieldId].add(f.value);
    perUseCase.set(f.useCaseId, entry);
  }
  const bubbleCounts = new Map<string, Bubble3D>();
  const domainsRepresented = new Set<string>();
  const aiTypesRepresented = new Set<string>();
  for (const e of perUseCase.values()) {
    for (const d of e.subDomain) domainsRepresented.add(d);
    for (const t of e.aiTechnologyType) aiTypesRepresented.add(t);
    if (e.subDomain.size === 0 || e.aiTechnologyType.size === 0 || e.isa95Level.size === 0) continue;
    for (const d of e.subDomain) {
      for (const t of e.aiTechnologyType) {
        for (const l of e.isa95Level) {
          const key = `${d}|${t}|${l}`;
          const existing = bubbleCounts.get(key);
          if (existing) existing.count += 1;
          else {
            bubbleCounts.set(key, {
              x: SHORT.subDomain[d],
              xFull: optionLabel("subDomain", d),
              y: SHORT.aiTechnologyType[t],
              yFull: optionLabel("aiTechnologyType", t),
              z: SHORT.isa95Level[l],
              zFull: optionLabel("isa95Level", l),
              count: 1,
            });
          }
        }
      }
    }
  }
  const axes: PlotAxes = {
    x: (getQuestion("subDomain")!.options ?? []).map((o) => SHORT.subDomain[o.key]),
    y: (getQuestion("aiTechnologyType")!.options ?? []).map((o) => SHORT.aiTechnologyType[o.key]),
    z: (getQuestion("isa95Level")!.options ?? []).map((o) => SHORT.isa95Level[o.key]),
  };
  const subDomainTotal = getQuestion("subDomain")!.options!.length;
  const aiTypeTotal = getQuestion("aiTechnologyType")!.options!.length;

  return (
    <div>
      <section className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">AI for Manufacturing</p>
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white">A shared repository of AI-in-manufacturing use cases</h1>
          <p className="mt-4 max-w-2xl text-lg text-slate-600 dark:text-slate-300">
            Collect real-world use cases, find ones relevant to your problem by describing it in plain language or by structured criteria, and give standards development organizations a use-case-derived view of where standards coverage has gaps.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/browse" className="rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
              Browse & Search Use Cases
            </Link>
            <Link href="/submit" className="rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800">
              Submit a Use Case
            </Link>
            <Link href="/sdo/overview" className="rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800">
              SDO Intelligence →
            </Link>
          </div>
          <p className="mt-6 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            The core survey takes about ten minutes. Save a draft, submit it when it&rsquo;s ready, and an admin reviews it before it&rsquo;s published. You can edit a published use case at any time; the changes go live after review.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,300px)_1fr]">
          <div className="flex flex-col justify-center rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-[56px] font-bold leading-none text-slate-900 dark:text-white">{total}</div>
            <div className="mt-2 text-sm text-slate-500 dark:text-slate-400">published AI-in-manufacturing use cases</div>
            <div className="mt-5 space-y-1 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <div>
                {domainsRepresented.size} / {subDomainTotal} manufacturing sub-domains represented
              </div>
              <div>
                {aiTypesRepresented.size} / {aiTypeTotal} AI technology types represented
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Use cases by business sector</h2>
            <div className="mt-4">
              <CategoryBarChart data={sectorBarData} />
            </div>
          </div>
        </div>

        <div className="mt-6 rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">How AI type, manufacturing sub-domain & ISA-95 level intersect</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Each bubble is a sub-domain / AI type / ISA-95 level combination that appears in the repository; the number on it is how many use cases share it (size and color repeat the count). Drag to rotate, scroll to zoom, hover for full names.
          </p>
          <div className="mt-4 h-[600px]">
            <UseCase3DPlot data={Array.from(bubbleCounts.values())} axes={axes} />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="grid gap-6 sm:grid-cols-2">
          <InfoCard
            title="For manufacturers & practitioners"
            body="Describe your problem in your own words to find similar use cases others have already solved, or filter by manufacturing function, AI type, sector, maturity and ISA-95 level."
            href="/browse"
            cta="Search use cases"
          />
          <InfoCard
            title="For standards development organizations"
            body="See which standards are in use and where submitters say they fall short, review consolidated standards gaps with their evidence, prioritize them transparently, place them on a roadmap, and assemble technical contribution packages — every number traceable to the use cases behind it."
            href="/sdo/overview"
            cta="Open SDO intelligence"
          />
        </div>
      </section>
    </div>
  );
}

function InfoCard({ title, body, href, cta }: { title: string; body: string; href: string; cta: string }) {
  return (
    <div className="flex flex-col rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-2 flex-1 text-sm text-slate-600 dark:text-slate-300">{body}</p>
      <Link href={href} className="mt-4 text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400">
        {cta} →
      </Link>
    </div>
  );
}
