import Link from "next/link";
import { parseWeights } from "@/lib/prioritization";
import { buildRoadmap, TIMEFRAMES, TIMEFRAME_LABELS } from "@/lib/roadmap";
import type { RawSearchParams } from "@/lib/searchParams";
import { EmptyState, PageHeader, Pill, Provenance, Section, btnSecondary } from "@/components/sdo/Widgets";
import DownloadLink from "@/components/sdo/DownloadLink";
import { STATUS_HELP, STATUS_TONE } from "../gaps/GapRegisterClient";

export const dynamic = "force-dynamic";

export default async function SdoRoadmapPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const sp = await searchParams;
  let weights = parseWeights(undefined);
  let customWeights = false;
  if (typeof sp.weights === "string") {
    try {
      weights = parseWeights(JSON.parse(sp.weights));
      customWeights = true;
    } catch {
      /* defaults */
    }
  }
  const approvedOnly = sp.approvedOnly === "1";
  const r = await buildRoadmap(weights, { approvedOnly });
  const total = r.counts.near + r.counts.mid + r.counts.long;
  const toggleHref = `/sdo/roadmap?${new URLSearchParams({ ...(customWeights ? { weights: JSON.stringify(weights) } : {}), ...(approvedOnly ? {} : { approvedOnly: "1" }) })}`;

  return (
    <div className="py-8">
      <PageHeader
        title="Standards development roadmap"
        actions={
          <>
            <Link href={toggleHref} className={btnSecondary}>
              {approvedOnly ? "Show all active gaps" : "Approved gaps only"}
            </Link>
            <DownloadLink href="/api/sdo/export/roadmap?format=csv" className={btnSecondary}>
              Export CSV
            </DownloadLink>
            <DownloadLink href="/api/sdo/export/roadmap?format=md" className={btnSecondary}>
              Export Markdown
            </DownloadLink>
          </>
        }
      >
        Consolidated gaps placed on a near / mid / long-term horizon. The horizon is the reviewer&apos;s recorded decision where one exists; otherwise it is the plurality of the submitters&apos; own timeframe votes (ties go to the nearer term). Within a horizon, gaps are ordered by priority score{customWeights ? " under the weights carried over from the Prioritization page" : " under default weights"}. Dependency hints list nearer-term gaps in the same category.
      </PageHeader>

      {total === 0 ? (
        <div className="mt-6">
          <EmptyState title="Nothing on the roadmap">
            {approvedOnly ? "No gap has been approved yet. Review gaps in the register, or show all active gaps." : "Build the gap register first."}
          </EmptyState>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          {TIMEFRAMES.map((t) => (
            <Section key={t} title={TIMEFRAME_LABELS[t]} intro={`${r.counts[t]} gap${r.counts[t] === 1 ? "" : "s"}`} aside={<Provenance kind={r.timeframes[t].some((i) => i.basis === "decided") ? "reviewed" : "computed"} />}>
              {r.timeframes[t].length === 0 ? (
                <p className="text-sm text-slate-500">None.</p>
              ) : (
                <ol className="space-y-3">
                  {r.timeframes[t].map((it) => (
                    <li key={it.id} className="rounded-lg border border-slate-100 p-3 dark:border-slate-800">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/sdo/gaps/${it.id}`} className="font-medium text-slate-900 hover:text-blue-600 hover:underline dark:text-white dark:hover:text-blue-400">
                          {it.title}
                        </Link>
                        <span className="shrink-0 text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{it.effectiveScore}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{it.categoryLabel}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <Pill tone={STATUS_TONE[it.status] ?? "slate"} title={STATUS_HELP[it.status]}>
                          {it.status}
                        </Pill>
                        <Pill tone={it.basis === "decided" ? "violet" : "slate"} title={it.basis === "decided" ? "Reviewer decision" : it.basis === "votes" ? `Submitter votes: near ${it.votes.near}, mid ${it.votes.mid}, long ${it.votes.long}` : "No votes; default horizon"}>
                          {it.basis === "decided" ? "decided" : it.basis === "votes" ? `votes ${it.votes.near}/${it.votes.mid}/${it.votes.long}` : "default"}
                        </Pill>
                        {it.safetyCritical > 0 && <Pill tone="red">{it.safetyCritical} safety-critical</Pill>}
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {it.supportCount} supporting use cases · {it.sectors} sectors
                        {it.priorityOverride != null && ` · manual priority ${it.priorityOverride}`}
                      </p>
                      {it.decisionNote && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Decision: {it.decisionNote}</p>}
                      {it.dependencies.length > 0 && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400" title="Nearer-term gaps in the same category">
                          Builds on: {it.dependencies.join("; ")}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </Section>
          ))}
        </div>
      )}

      {r.excluded.length > 0 && (
        <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">
          Not shown: {r.excluded.length} gap{r.excluded.length === 1 ? "" : "s"} ({approvedOnly ? "not approved, " : ""}merged or dismissed).
        </p>
      )}
    </div>
  );
}
