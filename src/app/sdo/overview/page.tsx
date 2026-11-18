import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { computeOverview } from "@/lib/sdoAnalytics";
import { filtersFromPageParams, type RawSearchParams } from "@/lib/searchParams";
import { questionLabel } from "@/lib/useCaseData";
import { PUBLISHED_WHERE } from "@/lib/useCaseWorkflow";
import FacetFilterBar from "@/components/sdo/FacetFilterBar";
import { BarList, CrossTabTable, PageHeader, Provenance, Section, StatTile, browseHref } from "@/components/sdo/Widgets";

export const dynamic = "force-dynamic";

const LANDSCAPE_ORDER = ["businessSector", "subDomain", "aiTechnologyType", "isa95Level", "maturity", "outcomeClassification", "rolloutScale", "processType"];

export default async function SdoOverviewPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const raw = await searchParams;
  const filters = filtersFromPageParams(raw);
  const [o, unfiltered, gapCount, approvedGaps] = await Promise.all([
    computeOverview(filters),
    prisma.useCase.count({ where: PUBLISHED_WHERE }),
    prisma.standardsGap.count({ where: { status: { not: "merged" } } }),
    prisma.standardsGap.count({ where: { status: "approved" } }),
  ]);
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) for (const x of v ?? []) qs.append(k, x);
  const scoped = (href: string) => (qs.toString() ? `${href}?${qs}` : href);

  return (
    <div className="py-8">
      <PageHeader title="Standards intelligence overview">
        What the repository&apos;s published use cases say about where AI is being applied in manufacturing, which standards are in use, where submitters report they fall short, and what is holding adoption back. Every number is a deterministic count over the current scope; click any bar to open the matching use cases.
      </PageHeader>

      <div className="mt-5">
        <Suspense fallback={null}>
          <FacetFilterBar total={o.total} unfiltered={unfiltered} />
        </Suspense>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatTile label="Use cases in scope" value={o.total} href={browseHref(filters)} hint="published only" />
        <StatTile label="Distinct standards reported" value={o.standards.top.length} href={scoped("/sdo/standards")} hint={`${o.standards.noneReported} use cases report none`} />
        <StatTile label="Reported insufficient" value={o.standards.insufficient.reduce((n, r) => n + r.count, 0)} hint="standard named in a shortfall statement" href={scoped("/sdo/standards")} />
        <StatTile label="Consolidated gaps" value={gapCount} hint={`${approvedGaps} approved by a reviewer`} href="/sdo/gaps" />
        <StatTile label="Safety-critical" value={o.adoption.safety.critical} hint={`${o.adoption.safety.trainingRequired} require operator training`} href={browseHref({ ...filters, safetyCritical: "yes" })} />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Section title="Where AI is being applied" intro="Distribution of the use cases in scope across the primary taxonomy dimensions." aside={<Provenance kind="computed" />}>
          <div className="grid gap-5 sm:grid-cols-2">
            {LANDSCAPE_ORDER.filter((k) => o.landscape[k]).map((k) => (
              <div key={k}>
                <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">{questionLabel(k)}</h3>
                <BarList rows={o.landscape[k]} total={o.total} limit={8} />
              </div>
            ))}
          </div>
        </Section>

        <Section
          title="Standards in use"
          intro="Standards named by submitters (any of the three standards questions). “Reported insufficient” counts use cases that also name the standard in their description of how existing standards fall short."
          aside={
            <Link href={scoped("/sdo/standards")} className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
              Full landscape →
            </Link>
          }
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Most used</h3>
              <BarList rows={o.standards.top} total={o.total} limit={10} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Reported insufficient</h3>
              <BarList rows={o.standards.insufficient} total={o.total} limit={10} emptyText="No shortfall statement names a specific standard in this scope." />
            </div>
          </div>
          <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-800 dark:text-slate-100">Top standards × manufacturing function</h3>
          <CrossTabTable tab={o.standards.byFunction} rowFilterKey="standardsUsed" colFilterKey="subDomain" />
        </Section>

        <Section
          title="Standards gaps"
          intro="Gap categories submitters selected, the single gap each called most critical, and where they think standardization effort should go first."
          aside={
            <Link href="/sdo/gaps" className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
              Gap register →
            </Link>
          }
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Most critical gap (one per use case)</h3>
              <BarList rows={o.gaps.critical} total={o.total} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">All gap categories named</h3>
              <BarList rows={o.gaps.categories} total={o.total} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Priority standardization opportunity</h3>
              <BarList rows={o.gaps.priority} total={o.total} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Critical gaps in difficult deployments</h3>
              <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Among partial / inconclusive / unsuccessful or paused use cases.</p>
              <BarList rows={o.gaps.inDifficultDeployments} emptyText="No difficult deployments in scope." />
            </div>
          </div>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Cross-sector reach of critical gaps</h3>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {o.gaps.crossSector.map((g) => (
                    <tr key={g.key}>
                      <td className="py-1 pr-2 text-slate-700 dark:text-slate-200">
                        <Link href={browseHref({ ...filters, criticalGap: g.key })} className="hover:underline">
                          {g.label}
                        </Link>
                      </td>
                      <td className="py-1 text-right tabular-nums text-slate-600 dark:text-slate-300">{g.sectors} sectors</td>
                      <td className="py-1 text-right tabular-nums text-slate-500 dark:text-slate-400">{g.count} uc</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Cross-technology reach of critical gaps</h3>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {o.gaps.crossAi.map((g) => (
                    <tr key={g.key}>
                      <td className="py-1 pr-2 text-slate-700 dark:text-slate-200">{g.label}</td>
                      <td className="py-1 text-right tabular-nums text-slate-600 dark:text-slate-300">{g.aiTypes} AI types</td>
                      <td className="py-1 text-right tabular-nums text-slate-500 dark:text-slate-400">{g.count} uc</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Section>

        <Section
          title="Roadmap signals"
          intro="Submitters' own view of when each standardization area is needed (the roadmap question), before any prioritization."
          aside={
            <Link href="/sdo/roadmap" className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
              Roadmap →
            </Link>
          }
        >
          <CrossTabTable tab={o.gaps.roadmap} />
        </Section>

        <Section title="Adoption and economics" intro="Barriers to scale, investment and payback as reported by submitters; medians are over use cases that reported a number." aside={<Provenance kind="submitter" />}>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Barriers to scale</h3>
              <BarList rows={o.adoption.barriers} total={o.total} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Data and interoperability challenges</h3>
              <BarList rows={o.adoption.dataChallenges} total={o.total} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Investment</h3>
              <BarList rows={o.adoption.investment} total={o.total} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Payback period</h3>
              <BarList rows={o.adoption.payback} total={o.total} />
            </div>
          </div>
          <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-800 dark:text-slate-100">Reported benefit medians</h3>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {o.adoption.benefitMedians.map((b) => (
                <tr key={b.key}>
                  <td className="py-1 text-slate-700 dark:text-slate-200">{b.label}</td>
                  <td className="py-1 text-right tabular-nums text-slate-600 dark:text-slate-300">{b.median === null ? "—" : `${b.median}%`}</td>
                  <td className="py-1 text-right tabular-nums text-xs text-slate-400">n={b.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section
          title="Assurance practice"
          intro="How much verification, monitoring and safety management the use cases report."
          aside={
            <Link href={scoped("/sdo/vvuq")} className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
              VVUQ analysis →
            </Link>
          }
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Verification scope</h3>
              <BarList rows={o.adoption.verificationScope} total={o.total} hideZero={false} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Monitoring cadence</h3>
              <BarList rows={o.adoption.monitoringCadence} total={o.total} hideZero={false} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Failure management</h3>
              <BarList rows={o.adoption.failureManagement} total={o.total} hideZero={false} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Safety severity (if safety-critical)</h3>
              <BarList rows={o.adoption.safety.severity} total={o.adoption.safety.critical} />
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Physical-AI use cases: {o.adoption.vvuq.physical}; of these {o.adoption.vvuq.vvuq} report formal VVUQ, {o.adoption.vvuq.virtualCommissioning} virtual commissioning, {o.adoption.vvuq.syntheticData} synthetic data for de-risking.
              </p>
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
