import Link from "next/link";
import { answerKeys, getQuestion, optionLabel } from "@/lib/formDefinition";
import type { SerializedUseCase } from "@/lib/serialize";

const SUB_DOMAIN = getQuestion("subDomain")!;
const AI_TYPE = getQuestion("aiTechnologyType")!;

export default function UseCaseCard({
  useCase,
  score,
  selectable,
  selected,
  onToggleSelect,
}: {
  useCase: SerializedUseCase;
  score?: number;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
}) {
  const a = useCase.answers;
  const maturity = typeof a.maturity === "string" && a.maturity ? optionLabel("maturity", a.maturity) : null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {selectable && (
            <input type="checkbox" className="mt-1.5" checked={!!selected} onChange={() => onToggleSelect?.(useCase.id)} aria-label={`Select ${useCase.title}`} />
          )}
          <div>
            <Link href={`/use-cases/${useCase.id}`} className="text-lg font-semibold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400">
              {useCase.title}
            </Link>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              {answerKeys(SUB_DOMAIN, a.subDomain)
                .slice(0, 2)
                .map((d, i) => (
                  <span key={d}>
                    {i > 0 && <span className="mr-2" aria-hidden>·</span>}
                    {optionLabel("subDomain", d)}
                  </span>
                ))}
              {maturity && (
                <>
                  <span aria-hidden>·</span>
                  <span>{maturity}</span>
                </>
              )}
              {a.safetyCritical === "yes" && (
                <>
                  <span aria-hidden>·</span>
                  <span className="rounded-full bg-red-50 px-2 py-0.5 font-medium text-red-700 dark:bg-red-950 dark:text-red-300">Safety critical</span>
                </>
              )}
              {useCase.status !== "published" && (
                <>
                  <span aria-hidden>·</span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                    {useCase.status === "pending" ? "Pending approval" : "Draft"}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
        {typeof score === "number" && (
          <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300" title="Semantic similarity to your query">
            {Math.round(score * 100)}% match
          </span>
        )}
      </div>

      <p className="mt-3 line-clamp-3 text-sm text-slate-600 dark:text-slate-300">{useCase.summary || (typeof a.manufacturingTask === "string" ? a.manufacturingTask : "")}</p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {answerKeys(AI_TYPE, a.aiTechnologyType).map((t) => (
          <span key={t} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {optionLabel("aiTechnologyType", t)}
          </span>
        ))}
      </div>
    </div>
  );
}
