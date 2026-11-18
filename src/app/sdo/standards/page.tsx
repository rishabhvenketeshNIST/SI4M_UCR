import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { computeOverview, standardsLandscape } from "@/lib/sdoAnalytics";
import { DOMAIN_LABELS, type StandardDomain } from "@/lib/standardsCatalog";
import { categoryLabel } from "@/lib/gapIntelligence";
import { filtersFromPageParams, type RawSearchParams } from "@/lib/searchParams";
import { PUBLISHED_WHERE } from "@/lib/useCaseWorkflow";
import FacetFilterBar from "@/components/sdo/FacetFilterBar";
import { BarList, CrossTabTable, PageHeader, Pill, Provenance, Section, browseHref, btnSecondary } from "@/components/sdo/Widgets";
import DownloadLink from "@/components/sdo/DownloadLink";

export const dynamic = "force-dynamic";

export default async function SdoStandardsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const filters = filtersFromPageParams(await searchParams);
  const [land, o, unfiltered] = await Promise.all([standardsLandscape(filters), computeOverview(filters), prisma.useCase.count({ where: PUBLISHED_WHERE })]);
  const used = land.standards.filter((s) => s.used > 0);
  const unused = land.standards.filter((s) => s.used === 0 && s.inCatalog);
  const domains = [...new Set(land.standards.map((s) => s.domain))];

  return (
    <div className="py-8">
      <PageHeader
        title="Standards landscape"
        actions={
          <>
            <DownloadLink href="/api/sdo/export/landscape?format=csv" className={btnSecondary}>
              Export CSV
            </DownloadLink>
            <DownloadLink href="/api/sdo/export/landscape?format=md" className={btnSecondary}>
              Export Markdown
            </DownloadLink>
          </>
        }
      >
        Which standards manufacturers report using with AI systems, in which functions and with which AI technologies, and which ones submitters say do not fully cover their needs. Usage counts are submitter-reported; catalog entries (organization, scope, overlaps) are maintained in the repository&apos;s standards catalog and carry public attributions only.
      </PageHeader>

      <div className="mt-5">
        <Suspense fallback={null}>
          <FacetFilterBar total={land.total} unfiltered={unfiltered} />
        </Suspense>
      </div>

      <div className="mt-6 grid gap-5">
        <Section title="Standards reported in use" intro={`${used.length} distinct standards across ${land.total} use cases; ${o.standards.noneReported} use cases report using none.`} aside={<Provenance kind="submitter" />}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Standard</th>
                  <th className="py-2 pr-3">Organization</th>
                  <th className="py-2 pr-3">Domain</th>
                  <th className="py-2 pr-3 text-right">Used</th>
                  <th className="py-2 pr-3 text-right" title="Use cases that name this standard in their description of how existing standards fall short">
                    Insufficient
                  </th>
                  <th className="py-2 pr-3 text-right">Sectors</th>
                  <th className="py-2 pr-3 text-right">Functions</th>
                  <th className="py-2 pr-3 text-right">AI types</th>
                  <th className="py-2">Addresses gap categories</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {used.map((s) => (
                  <tr key={s.key} className="align-top">
                    <td className="py-2 pr-3">
                      <Link href={browseHref({ ...filters, standardsUsed: s.key })} className="font-medium text-slate-800 hover:text-blue-600 hover:underline dark:text-slate-100 dark:hover:text-blue-400" title={s.covers}>
                        {s.name}
                      </Link>
                      {!s.inCatalog && (
                        <span className="ml-2">
                          <Pill tone="amber" title="Entered by a submitter as free text; not in the catalog">
                            free text
                          </Pill>
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">
                      {s.organization}
                      {s.committee && <span className="block text-xs text-slate-400">{s.committee}</span>}
                    </td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">{DOMAIN_LABELS[s.domain as StandardDomain] ?? s.domain}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{s.used}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{s.insufficient ? <span className="font-medium text-amber-700 dark:text-amber-300">{s.insufficient}</span> : <span className="text-slate-400">0</span>}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{s.sectors}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{s.functions}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{s.aiTypes}</td>
                    <td className="py-2 text-xs text-slate-500 dark:text-slate-400">{s.addresses.map(categoryLabel).join(", ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <div className="grid gap-5 lg:grid-cols-2">
          <Section title="Standards × AI technology" intro="Top 10 standards by the AI technology type of the use cases that report them.">
            <CrossTabTable tab={o.standards.byAiType} rowFilterKey="standardsUsed" colFilterKey="aiTechnologyType" />
          </Section>
          <Section title="Standards × maturity" intro="Do the standards in use differ between pilots and scaled deployments?">
            <CrossTabTable tab={o.standards.byMaturity} rowFilterKey="standardsUsed" colFilterKey="maturity" />
          </Section>
        </div>

        <Section title="Gaps reported alongside each standard" intro="For the most-used standards, the gap categories most often named by the same use cases — a pointer to where a standard is in use but something is still missing around it." aside={<Provenance kind="computed" />}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {o.standards.gapsWithStandard.map((g) => (
              <div key={g.standard} className="rounded-lg border border-slate-100 p-3 dark:border-slate-800">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{g.label}</p>
                <div className="mt-2">
                  <BarList rows={g.gaps} linkRows={false} />
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Catalog standards not yet reported in this scope" intro="Standards in the catalog that no use case in scope reports using. Potential applicability per use case is shown on each use case page (rule-based, inferred)." aside={<Provenance kind="inferred" />}>
          {domains.map((d) => {
            const list = unused.filter((s) => s.domain === d);
            if (!list.length) return null;
            return (
              <div key={d} className="mb-3">
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{DOMAIN_LABELS[d as StandardDomain] ?? d}</h3>
                <ul className="flex flex-wrap gap-1.5">
                  {list.map((s) => (
                    <li key={s.key} title={`${s.organization}${s.committee ? ` · ${s.committee}` : ""}\n${s.covers}`}>
                      <Pill>{s.name}</Pill>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {unused.length === 0 && <p className="text-sm text-slate-500">Every catalog standard is reported by at least one use case in scope.</p>}
        </Section>
      </div>
    </div>
  );
}
