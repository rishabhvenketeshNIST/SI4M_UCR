import Link from "next/link";
import type { ApplicabilityEntry, ApplicabilityStatus, ApplicabilityView } from "@/lib/standardsMapping";
import { STATUS_LABELS } from "@/lib/standardsMapping";
import { Pill, Provenance } from "@/components/sdo/Widgets";
import { STANDARDS_BY_KEY } from "@/lib/standardsCatalog";

const TONE: Record<ApplicabilityStatus, "blue" | "amber" | "slate" | "red" | "green"> = {
  "reported-use": "blue",
  "reported-limitation": "amber",
  potential: "slate",
  "coverage-gap": "red",
  unassessed: "slate",
};

function Entry({ e }: { e: ApplicabilityEntry }) {
  return (
    <li className="rounded-lg border border-slate-100 p-3 dark:border-slate-800">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-slate-800 dark:text-slate-100" title={e.covers}>
          {e.name}
        </span>
        <span className="text-xs text-slate-500">
          {e.organization}
          {e.committee ? ` · ${e.committee}` : ""}
        </span>
        {e.freeText && <Pill tone="amber">free text</Pill>}
        {e.statuses.map((s) => (
          <Pill key={s} tone={TONE[s]}>
            {STATUS_LABELS[s]}
          </Pill>
        ))}
      </div>
      {e.notes.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-slate-600 dark:text-slate-300">
          {e.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
      {(e.overlaps.length > 0 || e.complements.length > 0) && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {e.overlaps.length > 0 && <>Overlaps: {e.overlaps.join(", ")}. </>}
          {e.complements.length > 0 && <>Complements: {e.complements.join(", ")}.</>}
        </p>
      )}
    </li>
  );
}

/** Standards applicability block for one use case: what the submitter
 *  reported, what the catalog rules suggest could apply, and which reported
 *  gap categories no reported standard covers. */
export default function StandardsApplicability({ view, useCaseId }: { view: ApplicabilityView; useCaseId: string }) {
  const nothing = view.reported.length === 0 && view.potential.length === 0 && view.gapCategories.length === 0;
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Standards applicability</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Reported use and limitations come from the submitter. Potential applicability and coverage gaps are produced by the repository&apos;s catalog rules from the structured answers and are suggestions, not findings.
          </p>
        </div>
        <Link href={`/api/use-cases/${useCaseId}/standards`} className="text-xs text-slate-400 hover:underline">
          JSON
        </Link>
      </div>

      {nothing && <p className="mt-4 text-sm text-slate-500">No standards reported and no applicability rule fired for this use case.</p>}

      {view.reported.length > 0 && (
        <div className="mt-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            Reported by the submitter <Provenance kind="submitter" />
          </h3>
          <ul className="mt-2 space-y-2">
            {view.reported.map((e) => (
              <Entry key={e.key} e={e} />
            ))}
          </ul>
          {view.limitationText && (
            <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
              <span className="text-xs font-medium text-slate-500">Where standards fall short: </span>“{view.limitationText}”
            </p>
          )}
        </div>
      )}

      {view.potential.length > 0 && (
        <div className="mt-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            Potentially applicable, not reported <Provenance kind="inferred" />
          </h3>
          <ul className="mt-2 space-y-2">
            {view.potential.map((e) => (
              <Entry key={e.key} e={e} />
            ))}
          </ul>
        </div>
      )}

      {view.gapCategories.length > 0 && (
        <div className="mt-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            Gap categories reported <Provenance kind="inferred" />
          </h3>
          <ul className="mt-2 space-y-1 text-sm">
            {view.gapCategories.map((g) => (
              <li key={g.key} className="flex flex-wrap items-center gap-2">
                <span className="text-slate-800 dark:text-slate-100">{g.label}</span>
                {g.critical && <Pill tone="red">most critical</Pill>}
                {g.addressedBy.length > 0 ? <span className="text-xs text-slate-500">catalog standards that partially address this: {g.addressedBy.map((k) => STANDARDS_BY_KEY.get(k)?.name ?? k).join(", ")}</span> : <Pill tone="amber">no catalog standard addresses this category</Pill>}
              </li>
            ))}
          </ul>
          {view.gapText && (
            <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
              <span className="text-xs font-medium text-slate-500">Submitter&apos;s gap statement: </span>“{view.gapText}”
            </p>
          )}
        </div>
      )}
    </section>
  );
}
