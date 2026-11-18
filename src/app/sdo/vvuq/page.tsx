import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { loadDocs } from "@/lib/sdoAnalytics";
import { analyzeVvuq, type Count } from "@/lib/vvuq";
import { filtersFromPageParams, type RawSearchParams } from "@/lib/searchParams";
import { PUBLISHED_WHERE } from "@/lib/useCaseWorkflow";
import FacetFilterBar from "@/components/sdo/FacetFilterBar";
import { BarList, PageHeader, Pill, Provenance, Section, StatTile, browseHref } from "@/components/sdo/Widgets";

export const dynamic = "force-dynamic";

function Counts({ list, total, qid, filters }: { list: Count[]; total: number; qid: string; filters: Record<string, string[] | undefined> }) {
  return <BarList rows={list.map((c) => ({ key: c.key, label: c.label, count: c.count, filter: { ...stripUndefined(filters), [qid]: c.key } }))} total={total} hideZero={false} />;
}

function stripUndefined(f: Record<string, string[] | undefined>): Record<string, string[]> {
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v && v.length) as [string, string[]][]);
}

function UseCaseLinks({ ids, titles, max = 6 }: { ids: string[]; titles: Record<string, string>; max?: number }) {
  if (!ids.length) return null;
  return (
    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
      {ids.slice(0, max).map((id, i) => (
        <span key={id}>
          {i > 0 && ", "}
          <Link href={`/use-cases/${id}`} className="hover:underline" title={titles[id]}>
            {titles[id] ?? id}
          </Link>
        </span>
      ))}
      {ids.length > max && ` and ${ids.length - max} more`}
    </p>
  );
}

export default async function SdoVvuqPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const filters = filtersFromPageParams(await searchParams);
  const [docs, unfiltered] = await Promise.all([loadDocs(filters), prisma.useCase.count({ where: PUBLISHED_WHERE })]);
  const v = analyzeVvuq(docs);
  const titles = Object.fromEntries(docs.map((d) => [d.id, d.title]));
  const pct = (n: number) => (v.total ? `${Math.round((n / v.total) * 100)}%` : "—");

  return (
    <div className="py-8">
      <PageHeader title="Verification, validation and uncertainty quantification">
        How the use cases in scope test, monitor and de-risk their AI systems, and where assurance practice looks thin. Tallies are counts of submitter answers; the weaknesses and benchmarking opportunities are produced by fixed rules over those answers (each lists the use cases it rests on).
      </PageHeader>

      <div className="mt-5">
        <Suspense fallback={null}>
          <FacetFilterBar total={v.total} unfiltered={unfiltered} />
        </Suspense>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Model-only validation" value={v.modelOnlyValidation.count} hint={`${pct(v.modelOnlyValidation.count)} verified model outputs but not the whole system`} />
        <StatTile label="Safety-critical without assurance" value={v.safetyWithoutAssurance.count} hint="safety-critical, but no verification or no formal monitoring" />
        <StatTile label="Production without verification" value={v.productionWithoutVerification.count} hint="scaled or fully deployed, verified ad hoc or not at all" />
        <StatTile label="Benefits claimed, unverified" value={v.benefitsWithoutVerification.count} hint="quantified benefit reported with no verification method" />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Section title="Verification scope" intro="What part of the AI system has been verified." aside={<Provenance kind="submitter" />}>
          <Counts list={v.verificationScope} total={v.total} qid="verificationScope" filters={filters} />
        </Section>
        <Section title="Verification method" intro="How the system was evaluated before or during deployment." aside={<Provenance kind="submitter" />}>
          <Counts list={v.verificationMethod} total={v.total} qid="verificationMethod" filters={filters} />
        </Section>
        <Section title="Monitoring cadence and scope" aside={<Provenance kind="submitter" />}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Counts list={v.monitoringCadence} total={v.total} qid="monitoringCadence" filters={filters} />
            <Counts list={v.monitoringScope} total={v.total} qid="monitoringScope" filters={filters} />
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Drift handling: {v.driftHandling.dataDrift} monitor data drift, {v.driftHandling.modelDrift} monitor model drift, {v.driftHandling.neither} monitor neither.
          </p>
        </Section>
        <Section title="Failure management and model lifecycle" aside={<Provenance kind="submitter" />}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Counts list={v.failureManagement} total={v.total} qid="failureManagement" filters={filters} />
            <Counts list={v.modelLifecycle} total={v.total} qid="modelLifecycle" filters={filters} />
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Digital twin used: {v.digitalTwin.yes} yes · {v.digitalTwin.no} no · {v.digitalTwin.unanswered} unanswered.
          </p>
        </Section>
        <Section title="Physical AI de-risking" intro={`Among ${v.uncertaintyHandling.physicalTotal} physical-AI use cases in scope.`} aside={<Provenance kind="submitter" />}>
          <Counts list={v.deriskMethod} total={v.uncertaintyHandling.physicalTotal} qid="deriskMethod" filters={filters} />
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Formal VVUQ {v.uncertaintyHandling.vvuq} · out-of-distribution filtering {v.uncertaintyHandling.oodFiltering} · rare-event / corner-case testing {v.uncertaintyHandling.rareEvent}.
          </p>
        </Section>
        <Section title="Assurance weaknesses" intro="Patterns a standards committee may want to address. Rule-derived; the rule is stated in each item." aside={<Provenance kind="inferred" />}>
          {v.weaknesses.length === 0 ? (
            <p className="text-sm text-slate-500">No weaknesses triggered in this scope.</p>
          ) : (
            <ul className="space-y-3">
              {v.weaknesses.map((w) => (
                <li key={w.title}>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{w.title}</p>
                    <Pill tone="amber">{w.useCaseIds.length}</Pill>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{w.detail}</p>
                  <UseCaseLinks ids={w.useCaseIds} titles={titles} />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <div className="mt-5">
        <Section title="Benchmarking and test-method opportunities" intro="Where a shared benchmark, test method or reporting format would let results be compared across deployments. Each opportunity names the evidence it is based on." aside={<Provenance kind="inferred" />}>
          {v.opportunities.length === 0 ? (
            <p className="text-sm text-slate-500">No opportunities triggered in this scope.</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {v.opportunities.map((o) => (
                <li key={o.title} className="rounded-lg border border-slate-100 p-3 dark:border-slate-800">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{o.title}</p>
                    <Pill tone="blue">{o.evidenceCount} use cases</Pill>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{o.rationale}</p>
                  <UseCaseLinks ids={o.useCaseIds} titles={titles} />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        Open the use cases behind any tile in <Link href={browseHref(stripUndefined(filters))} className="underline">Browse &amp; Search</Link>.
      </p>
    </div>
  );
}
