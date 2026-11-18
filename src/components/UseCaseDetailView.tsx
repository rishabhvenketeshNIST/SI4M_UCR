import type { SerializedUseCase } from "@/lib/serialize";
import {
  ALL_QUESTIONS,
  FORM,
  answerKeys,
  displayAnswer,
  isEmptyAnswer,
  isQuestionVisible,
  isSectionVisible,
  optionLabel,
  type Answers,
  type Question,
  type RoadmapAnswer,
} from "@/lib/formDefinition";

// Read-only rendering of one use case, grouped like the form. Shared by the
// public detail page and the admin review page.

const HIDDEN_ON_DETAIL = new Set(["title", "summary", "contactConsent", "publishName", "submitterRole"]);

function Tags({ q, value }: { q: Question; value: unknown }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {answerKeys(q, value).map((k) => (
        <span key={k} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {optionLabel(q.id, k)}
        </span>
      ))}
    </div>
  );
}

function Roadmap({ q, value }: { q: Question; value: RoadmapAnswer }) {
  return (
    <table className="mt-1.5 w-full text-sm">
      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
        {(q.rows ?? [])
          .filter((r) => value.timeframe?.[r.key])
          .map((r) => (
            <tr key={r.key} className="align-top">
              <td className="py-1.5 pr-3 text-slate-700 dark:text-slate-200">
                {r.label}
                {value.notes?.[r.key] && <div className="text-xs text-slate-500 dark:text-slate-400">{value.notes[r.key]}</div>}
              </td>
              <td className="py-1.5 text-right">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {optionLabel(q.id, value.timeframe[r.key])}
                </span>
              </td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}

function Field({ q, value }: { q: Question; value: unknown }) {
  return (
    <div>
      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{q.label}</h3>
      {q.type === "multi" ? (
        <Tags q={q} value={value} />
      ) : q.type === "roadmap-grid" ? (
        <Roadmap q={q} value={value as RoadmapAnswer} />
      ) : (
        <p className="mt-1.5 whitespace-pre-wrap text-slate-700 dark:text-slate-200">{displayAnswer(q, value)}</p>
      )}
    </div>
  );
}

export function UseCaseHeader({ uc, badges }: { uc: SerializedUseCase; badges?: React.ReactNode }) {
  const a = uc.answers;
  const highlights = ALL_QUESTIONS.filter((q) => q.flags?.highlight && q.id !== "aiTechnologyType" && isQuestionVisible(q, a) && !isEmptyAnswer(q, a[q.id]));
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {badges}
        {highlights.map((q) => {
          const text = q.type === "yes-no" ? (a[q.id] === "yes" ? q.label.replace("?", "") : null) : displayAnswer(q, a[q.id]);
          if (!text) return null;
          const danger = q.id === "safetyCritical";
          return (
            <span
              key={q.id}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                danger ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {text}
            </span>
          );
        })}
      </div>
      <h1 className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">{uc.title || "Untitled use case"}</h1>
      {uc.summary && <p className="mt-1 text-slate-600 dark:text-slate-300">{uc.summary}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {answerKeys(ALL_QUESTIONS.find((q) => q.id === "aiTechnologyType")!, a.aiTechnologyType).map((t) => (
          <span key={t} className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            {optionLabel("aiTechnologyType", t)}
          </span>
        ))}
      </div>
    </>
  );
}

export default function UseCaseDetailView({ uc }: { uc: SerializedUseCase }) {
  const a: Answers = uc.answers;
  const anonymous = a.publishName === "no";

  return (
    <div className="space-y-6">
      {FORM.filter((s) => isSectionVisible(s, a)).map((section) => {
        const questions = section.questions.filter((q) => !HIDDEN_ON_DETAIL.has(q.id) && isQuestionVisible(q, a) && !isEmptyAnswer(q, a[q.id]));
        if (questions.length === 0) return null;
        return (
          <section key={section.id} className="space-y-5 border-t border-slate-200 pt-6 dark:border-slate-800">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{section.title}</h2>
            {questions.map((q) => (
              <Field key={q.id} q={q} value={a[q.id]} />
            ))}
          </section>
        );
      })}

      <div className="border-t border-slate-200 pt-4 text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
        {uc.synthetic ? (
          <>Generated demonstration use case. Not a real submission.</>
        ) : anonymous ? (
          <>Submitted anonymously{uc.publishedAt && <> · published {new Date(uc.publishedAt).toLocaleDateString()}</>}</>
        ) : (
          <>
            Submitted by {uc.submitterName || "Anonymous"}
            {uc.submitterOrg ? `, ${uc.submitterOrg}` : ""}
            {typeof a.submitterRole === "string" && a.submitterRole ? ` (${a.submitterRole})` : ""}
            {uc.publishedAt && <> · published {new Date(uc.publishedAt).toLocaleDateString()}</>}
          </>
        )}
      </div>
    </div>
  );
}
