import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser, isAdmin, isApprovedUser } from "@/lib/auth";
import { getGap, relatedGaps, categoryLabel } from "@/lib/gapIntelligence";
import { CRITERIA, DEFAULT_WEIGHTS, scoreGap } from "@/lib/prioritization";
import { parseAnswers } from "@/lib/serialize";
import { optionLabel } from "@/lib/formDefinition";
import { STANDARDS_BY_KEY, reportedStandards } from "@/lib/standardsCatalog";
import { PageHeader, Pill, Provenance, Section, btnSecondary } from "@/components/sdo/Widgets";
import DownloadLink from "@/components/sdo/DownloadLink";
import { STATUS_HELP, STATUS_TONE } from "../GapRegisterClient";
import GapReviewPanel from "./GapReviewPanel";
import PackagePanel from "./PackagePanel";
import { serializePackage } from "@/app/api/sdo/gaps/[id]/package/serialize";

export const dynamic = "force-dynamic";

const TF: Record<string, string> = { near: "Near-term (0–2 yr)", mid: "Mid-term (2–5 yr)", long: "Long-term (5+ yr)" };

export default async function GapDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [gap, user] = await Promise.all([getGap(id), getSessionUser()]);
  if (!gap) notFound();
  const [related, latestPkg, audit, mergedInto, allGaps] = await Promise.all([
    relatedGaps(id),
    prisma.gapPackage.findFirst({ where: { gapId: id }, orderBy: { createdAt: "desc" } }),
    prisma.auditEvent.findMany({ where: { target: id }, orderBy: { createdAt: "desc" }, take: 20 }),
    gap.mergedIntoId ? prisma.standardsGap.findUnique({ where: { id: gap.mergedIntoId }, select: { id: true, title: true } }) : null,
    prisma.standardsGap.findMany({ where: { id: { not: id }, status: { not: "merged" } }, select: { id: true, title: true }, orderBy: { title: "asc" } }),
  ]);
  const a = gap.aggregatesParsed;
  const score = scoreGap(a, DEFAULT_WEIGHTS);
  const evidence = gap.useCases.map((l) => {
    const ans = parseAnswers(l.useCase.answers);
    const txt = (k: string) => (typeof ans[k] === "string" ? (ans[k] as string) : "");
    return {
      id: l.useCase.id,
      title: l.useCase.title,
      summary: l.useCase.summary,
      source: l.source,
      confidence: l.confidence,
      gapDetail: txt("gapDetail"),
      standardsShortfall: txt("standardsShortfall"),
      currentAlternative: txt("currentAlternative"),
      recommendation: txt("recommendation"),
      maturity: optionLabel("maturity", String(ans.maturity ?? "")),
      outcome: optionLabel("outcomeClassification", String(ans.outcomeClassification ?? "")),
      safety: ans.safetyCritical === "yes",
      medoid: a.medoidUseCaseId === l.useCase.id,
    };
  });
  const stdCounts = new Map<string, number>();
  for (const l of gap.useCases) for (const k of reportedStandards(parseAnswers(l.useCase.answers))) stdCounts.set(k, (stdCounts.get(k) ?? 0) + 1);
  const standards = [...stdCounts.entries()]
    .map(([k, n]) => ({ key: k, name: STANDARDS_BY_KEY.get(k)?.name ?? optionLabel("standardsUsed", k), org: STANDARDS_BY_KEY.get(k)?.organization ?? "", count: n, addresses: STANDARDS_BY_KEY.get(k)?.addresses?.includes(gap.category) ?? false }))
    .sort((x, y) => y.count - x.count);
  const userNames = new Map((await prisma.user.findMany({ where: { id: { in: audit.map((e) => e.userId).filter((x): x is string => !!x) } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));

  return (
    <div className="py-8">
      <Link href="/sdo/gaps" className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400">
        ← Gap register
      </Link>
      <div className="mt-3">
        <PageHeader
          title={gap.title}
          actions={
            <>
              <Link href={`/sdo/prioritization#${gap.id}`} className={btnSecondary}>
                In ranking
              </Link>
              {latestPkg && (
                <DownloadLink href={`/api/sdo/export/package?id=${gap.id}`} className={btnSecondary}>
                  Export package (Markdown)
                </DownloadLink>
              )}
            </>
          }
        >
          <span className="mr-2">{categoryLabel(gap.category)}</span>
          <Pill tone={STATUS_TONE[gap.status] ?? "slate"} title={STATUS_HELP[gap.status]}>
            {gap.status}
          </Pill>
          {gap.decidedTimeframe && (
            <span className="ml-2">
              <Pill tone="violet">{TF[gap.decidedTimeframe]} · decided</Pill>
            </span>
          )}
          {mergedInto && (
            <span className="ml-2 text-sm">
              merged into{" "}
              <Link href={`/sdo/gaps/${mergedInto.id}`} className="underline">
                {mergedInto.title}
              </Link>
            </span>
          )}
        </PageHeader>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Section title="Gap statement" aside={<Provenance kind={gap.reviewedAt ? "reviewed" : "inferred"} />} intro={gap.reviewedAt ? `Wording confirmed or edited by a reviewer on ${gap.reviewedAt.toLocaleDateString()}.` : "Initial wording is the most central submitter statement in this cluster; a reviewer can edit it."}>
            <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-100">{gap.description}</p>
            {gap.reviewNote && <p className="mt-3 rounded-md bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">Reviewer note: {gap.reviewNote}</p>}
          </Section>

          <Section title={`Supporting use cases (${evidence.length})`} intro="“Most-critical” links come from use cases that named this gap category as their single most critical gap and whose statement clustered here (confidence = cosine similarity to the central statement). “Category-only” links are weaker: the category was selected but the statement was about something else or absent." aside={<Provenance kind="submitter" />}>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {evidence.map((e) => (
                <li key={e.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/use-cases/${e.id}`} className="font-medium text-slate-900 hover:text-blue-600 hover:underline dark:text-white dark:hover:text-blue-400">
                      {e.title}
                    </Link>
                    <Pill tone={e.source === "critical" ? "blue" : e.source === "manual" ? "green" : "slate"} title={`Link source: ${e.source}`}>
                      {e.source === "critical" ? "most-critical" : e.source === "manual" ? "added by reviewer" : "category-only"} · {e.confidence.toFixed(2)}
                    </Pill>
                    {e.medoid && <Pill tone="violet" title="The statement other members are compared against">central statement</Pill>}
                    {e.safety && <Pill tone="red">safety-critical</Pill>}
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {e.maturity} · {e.outcome}
                    </span>
                  </div>
                  {e.gapDetail && <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-200">“{e.gapDetail}”</p>}
                  {(e.standardsShortfall || e.currentAlternative || e.recommendation) && (
                    <dl className="mt-1.5 grid gap-1 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-3">
                      {e.standardsShortfall && (
                        <div>
                          <dt className="font-medium text-slate-500 dark:text-slate-400">Where standards fall short</dt>
                          <dd>{e.standardsShortfall}</dd>
                        </div>
                      )}
                      {e.currentAlternative && (
                        <div>
                          <dt className="font-medium text-slate-500 dark:text-slate-400">Current workaround</dt>
                          <dd>{e.currentAlternative}</dd>
                        </div>
                      )}
                      {e.recommendation && (
                        <div>
                          <dt className="font-medium text-slate-500 dark:text-slate-400">Submitter recommendation</dt>
                          <dd>{e.recommendation}</dd>
                        </div>
                      )}
                    </dl>
                  )}
                </li>
              ))}
            </ul>
          </Section>

          <PackagePanel gapId={gap.id} canGenerate={isApprovedUser(user)} admin={isAdmin(user)} initial={latestPkg ? serializePackage(latestPkg) : null} />
        </div>

        <div className="space-y-5">
          <Section title="Priority score" intro="Default weights. Change weights on the Prioritization page." aside={<Provenance kind="computed" />}>
            <p className="text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {gap.priorityOverride ?? score.total}
              <span className="ml-2 text-sm font-normal text-slate-500">/ 100</span>
            </p>
            {gap.priorityOverride != null && (
              <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                Manual override (computed {score.total}). Justification: {gap.overrideJustification}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Confidence {score.confidence}: {score.confidenceReason}
            </p>
            <table className="mt-3 w-full text-xs">
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {score.criteria.map((c) => {
                  const def = CRITERIA.find((x) => x.key === c.key)!;
                  return (
                    <tr key={c.key} title={`${def.description}\n${c.explanation}`}>
                      <td className="py-1 pr-2 text-slate-700 dark:text-slate-200">{def.label}</td>
                      <td className="py-1 pr-2 text-right tabular-nums text-slate-500">×{c.weight}</td>
                      <td className="w-24 py-1">
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                          <div className="h-1.5 rounded-full bg-blue-500" style={{ width: `${Math.round(c.value * 100)}%` }} />
                        </div>
                      </td>
                      <td className="py-1 pl-2 text-right tabular-nums text-slate-700 dark:text-slate-200">{c.value.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Section>

          <Section title="Profile" aside={<Provenance kind="computed" />}>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Sectors</dt>
                <dd className="text-slate-700 dark:text-slate-200">{(a.sectors ?? []).map((k) => optionLabel("businessSector", k)).join(", ") || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Manufacturing functions</dt>
                <dd className="text-slate-700 dark:text-slate-200">{(a.functions ?? []).map((k) => optionLabel("subDomain", k)).join(", ") || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">AI technologies</dt>
                <dd className="text-slate-700 dark:text-slate-200">{(a.aiTypes ?? []).map((k) => optionLabel("aiTechnologyType", k)).join(", ") || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Urgency votes</dt>
                <dd className="tabular-nums text-slate-700 dark:text-slate-200">
                  near {a.timeframes?.near ?? 0} · mid {a.timeframes?.mid ?? 0} · long {a.timeframes?.long ?? 0}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Safety-critical / severe or worse</dt>
                <dd className="tabular-nums text-slate-700 dark:text-slate-200">
                  {a.safetyCritical ?? 0} / {(a.severity?.severe ?? 0) + (a.severity?.catastrophic ?? 0)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Standards used by supporting use cases</dt>
                <dd className="text-slate-700 dark:text-slate-200">
                  {standards.length === 0 && "none reported"}
                  {standards.map((s) => (
                    <span key={s.key} className="mr-1 inline-block" title={`${s.org}${s.addresses ? " · partially addresses this category" : ""}`}>
                      <Pill tone={s.addresses ? "green" : "slate"}>
                        {s.name} ({s.count})
                      </Pill>
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
          </Section>

          <Section title="Related gaps" intro="Other gaps whose central statements are similar (suggestions for merge or cross-reference; nothing is merged automatically)." aside={<Provenance kind="inferred" />}>
            {related.length === 0 ? (
              <p className="text-sm text-slate-500">None above the similarity threshold.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {related.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2">
                    <Link href={`/sdo/gaps/${r.id}`} className="text-slate-700 hover:underline dark:text-slate-200">
                      {r.title}
                    </Link>
                    <span className="shrink-0 text-xs tabular-nums text-slate-400">{r.similarity.toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {isAdmin(user) && <GapReviewPanel gap={{ id: gap.id, title: gap.title, description: gap.description, status: gap.status, reviewNote: gap.reviewNote, priorityOverride: gap.priorityOverride, overrideJustification: gap.overrideJustification, decidedTimeframe: gap.decidedTimeframe, decisionNote: gap.decisionNote, mergedIntoId: gap.mergedIntoId }} others={allGaps} computedScore={score.total} />}

          <Section title="Audit trail" intro="Decisions and generations recorded for this gap.">
            {audit.length === 0 ? (
              <p className="text-sm text-slate-500">No events yet.</p>
            ) : (
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {audit.map((e) => (
                  <li key={e.id}>
                    <span className="tabular-nums text-slate-400">{e.createdAt.toLocaleString()}</span> · {e.action} · {e.userId ? userNames.get(e.userId) ?? "user" : "system"}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
