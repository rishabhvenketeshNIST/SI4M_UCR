import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { listGaps, categoryLabel } from "@/lib/gapIntelligence";
import { DEFAULT_WEIGHTS, scoreGap } from "@/lib/prioritization";
import { EmptyState, PageHeader, Pill, Provenance, Section, btnSecondary } from "@/components/sdo/Widgets";
import DownloadLink from "@/components/sdo/DownloadLink";
import { STATUS_HELP, STATUS_TONE } from "../gaps/GapRegisterClient";
import { PACKAGE_STATUS_LABELS, parseEdits, parseReviews, reviewSummary, type PackageStatus } from "@/lib/packageReview";

export const dynamic = "force-dynamic";

export default async function SdoContributionsPage() {
  const [gaps, packages] = await Promise.all([listGaps(), prisma.gapPackage.findMany({ orderBy: { createdAt: "desc" }, select: { id: true, gapId: true, createdAt: true, provider: true, model: true, promptVersion: true, status: true, reviewedContent: true, sectionReviews: true } })]);
  const latest = new Map<string, (typeof packages)[number]>();
  for (const p of packages) if (!latest.has(p.gapId)) latest.set(p.gapId, p);
  const active = gaps
    .filter((g) => g.status !== "merged" && g.status !== "dismissed")
    .map((g) => ({ g, score: g.priorityOverride ?? scoreGap(g.aggregatesParsed, DEFAULT_WEIGHTS).total, pkg: latest.get(g.id) ?? null }))
    .sort((a, b) => Number(!!b.pkg) - Number(!!a.pkg) || b.score - a.score);
  const withPkg = active.filter((x) => x.pkg).length;

  return (
    <div className="py-8">
      <PageHeader title="Technical contribution packages">
        For each consolidated gap, a committee-ready package: problem statement, affected industries and technologies, supporting use cases, existing standards and their reported limitations, current workarounds, and draft scope, requirements, metrics, test methods and VVUQ considerations. Evidence sections are computed from the repository; draft sections are produced by the language model from that evidence, stored with the model and prompt version, and labelled <Provenance kind="ai" /> until a reviewer accepts or rewrites them. Reviewers edit sections in place, record a verdict and note per section, and can regenerate with that feedback; accepted sections are carried over. Packages export to Markdown with their review state.
      </PageHeader>

      {active.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No gaps available">
            Build the <Link href="/sdo/gaps" className="underline">gap register</Link> first.
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6">
          <Section title={`Gaps (${active.length})`} intro={`${withPkg} with a generated package. Generate or regenerate from a gap's page.`}>
            <table className="w-full text-sm">
              <thead className="text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Gap</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3 text-right">Priority</th>
                  <th className="py-2 pr-3 text-right">Evidence</th>
                  <th className="py-2 pr-3">Package</th>
                  <th className="py-2 pr-3">Review</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {active.map(({ g, score, pkg }) => (
                  <tr key={g.id} className="align-top">
                    <td className="py-2 pr-3">
                      <Link href={`/sdo/gaps/${g.id}`} className="font-medium text-slate-900 hover:text-blue-600 hover:underline dark:text-white dark:hover:text-blue-400">
                        {g.title}
                      </Link>
                      <span className="block text-xs text-slate-500">{categoryLabel(g.category)}</span>
                    </td>
                    <td className="py-2 pr-3">
                      <Pill tone={STATUS_TONE[g.status] ?? "slate"} title={STATUS_HELP[g.status]}>
                        {g.status}
                      </Pill>
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{score}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">{g.evidenceCount}</td>
                    <td className="py-2 pr-3 text-xs text-slate-600 dark:text-slate-300">
                      {pkg ? (
                        <>
                          {pkg.createdAt.toLocaleDateString()} · {pkg.provider}/{pkg.model}
                          <span className="block text-slate-400">prompt {pkg.promptVersion}</span>
                        </>
                      ) : (
                        <span className="text-slate-400">not generated</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-xs">
                      {pkg ? (() => {
                        const sum = reviewSummary(parseReviews(pkg.sectionReviews), parseEdits(pkg.reviewedContent));
                        const st = (pkg.status in PACKAGE_STATUS_LABELS ? pkg.status : "draft") as PackageStatus;
                        return (
                          <>
                            <Pill tone={st === "approved" ? "green" : st === "under_review" ? "blue" : "slate"}>{PACKAGE_STATUS_LABELS[st]}</Pill>
                            <span className="ml-2 text-slate-500">
                              {sum.accepted} accepted · {sum.needsWork} needs work · {sum.pending} pending{sum.edited ? ` · ${sum.edited} edited` : ""}
                            </span>
                          </>
                        );
                      })() : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      {pkg ? (
                        <DownloadLink href={`/api/sdo/export/package?id=${g.id}`} className={btnSecondary}>
                          Markdown
                        </DownloadLink>
                      ) : (
                        <Link href={`/sdo/gaps/${g.id}`} className={btnSecondary}>
                          Open gap
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </div>
      )}
    </div>
  );
}
