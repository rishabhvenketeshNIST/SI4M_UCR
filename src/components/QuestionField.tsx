"use client";

import { useMemo } from "react";
import type { BenefitAnswer, Question, RoadmapAnswer } from "@/lib/formDefinition";
import CheckboxGroupWithOther from "@/components/CheckboxGroupWithOther";
import RadioGroup from "@/components/RadioGroup";

// Renders one question of the form definition, for every question type.

const inputClass =
  "block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900";

export default function QuestionField({
  question: q,
  value,
  onChange,
  error,
  required,
}: {
  question: Question;
  value: unknown;
  onChange: (next: unknown) => void;
  error?: string;
  /** Whether the asterisk shows (depends on section rules, not just q.required). */
  required?: boolean;
}) {
  return (
    <div id={`field-${q.id}`} className="scroll-mt-24">
      <label className="block text-sm font-medium text-slate-900 dark:text-white">
        {q.label}
        {required && (
          <span className="ml-1 text-red-500" aria-label="required">
            *
          </span>
        )}
      </label>
      {q.hint && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{q.hint}</p>}
      <div className="mt-2">
        <Control q={q} value={value} onChange={onChange} />
      </div>
      {error && (
        <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function Control({ q, value, onChange }: { q: Question; value: unknown; onChange: (next: unknown) => void }) {
  switch (q.type) {
    case "short-text":
      return <input className={inputClass} value={str(value)} onChange={(e) => onChange(e.target.value)} maxLength={q.maxLength ?? 300} placeholder={q.placeholder} />;
    case "long-text":
      return <TextArea value={str(value)} onChange={onChange} maxLength={q.maxLength ?? 3000} />;
    case "yes-no":
      return (
        <RadioGroup
          name={q.id}
          terms={[
            { key: "yes", label: "Yes" },
            { key: "no", label: "No" },
          ]}
          value={str(value)}
          onChange={onChange}
        />
      );
    case "single":
      return <SingleChoice q={q} value={str(value)} onChange={onChange} />;
    case "multi":
      return (
        <CheckboxGroupWithOther
          terms={q.options ?? []}
          value={Array.isArray(value) ? (value as string[]) : []}
          onChange={onChange}
          allowOther={!!q.allowOther}
          columns={(q.options ?? []).some((o) => o.label.length > 40) ? 1 : 2}
        />
      );
    case "benefit-matrix":
      return <BenefitMatrix q={q} value={value as Partial<BenefitAnswer> | undefined} onChange={onChange} />;
    case "roadmap-grid":
      return <RoadmapGrid q={q} value={value as Partial<RoadmapAnswer> | undefined} onChange={onChange} />;
  }
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function TextArea({ value, onChange, maxLength }: { value: string; onChange: (v: string) => void; maxLength: number }) {
  const rows = maxLength >= 3000 ? 5 : maxLength >= 1500 ? 4 : 3;
  const nearLimit = value.length > maxLength * 0.9;
  return (
    <div>
      <textarea className={inputClass} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} maxLength={maxLength} />
      <div className={`mt-0.5 text-right text-[11px] ${nearLimit ? "text-amber-600 dark:text-amber-400" : "text-slate-400 dark:text-slate-500"}`}>
        {value.length.toLocaleString()} / {maxLength.toLocaleString()}
      </div>
    </div>
  );
}

/** Radio list, plus an "Other" radio with a text box when the question allows it. */
function SingleChoice({ q, value, onChange }: { q: Question; value: string; onChange: (v: string) => void }) {
  const options = useMemo(() => q.options ?? [], [q.options]);
  const known = useMemo(() => new Set(options.map((o) => o.key)), [options]);
  const isOther = value !== "" && !known.has(value);
  const columns = options.length <= 3 ? 3 : options.some((o) => o.label.length > 40) ? 1 : 2;
  return (
    <div className="space-y-2">
      <RadioGroup name={q.id} terms={options} value={isOther ? "" : value} onChange={onChange} columns={columns} />
      {q.allowOther && (
        <div className="flex items-center gap-2">
          <label className="flex shrink-0 items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <input type="radio" name={q.id} checked={isOther} onChange={() => onChange(isOther ? value : " ")} />
            Other:
          </label>
          <input
            type="text"
            className={inputClass}
            value={isOther ? value.trimStart() : ""}
            placeholder="Please specify"
            maxLength={200}
            onChange={(e) => onChange(e.target.value ? e.target.value : " ")}
            onBlur={(e) => {
              if (!e.target.value.trim()) onChange("");
            }}
          />
        </div>
      )}
    </div>
  );
}

function BenefitMatrix({ q, value, onChange }: { q: Question; value: Partial<BenefitAnswer> | undefined; onChange: (v: BenefitAnswer) => void }) {
  const selected = value?.selected ?? [];
  const percent = value?.percent ?? {};
  const set = (next: Partial<BenefitAnswer>) => onChange({ selected, percent, ...next });
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {(q.benefits ?? []).map((b) => {
        const checked = selected.includes(b.key);
        const hasPercent = b.key !== "notYetMeasured";
        return (
          <div
            key={b.key}
            className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm ${
              checked ? "border-blue-400 bg-blue-50 dark:border-blue-600 dark:bg-blue-950/40" : "border-slate-200 dark:border-slate-700"
            }`}
          >
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  set({
                    selected: checked ? selected.filter((k) => k !== b.key) : [...selected, b.key],
                  })
                }
              />
              <span>{b.label}</span>
            </label>
            {checked && hasPercent && (
              <span className="flex shrink-0 items-center gap-1 text-xs text-slate-500">
                <input
                  type="number"
                  min={0}
                  max={1000}
                  step="any"
                  className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-right text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={percent[b.key] ?? ""}
                  placeholder="%"
                  onChange={(e) => set({ percent: { ...percent, [b.key]: e.target.value === "" ? null : Number(e.target.value) } })}
                />
                %
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function RoadmapGrid({ q, value, onChange }: { q: Question; value: Partial<RoadmapAnswer> | undefined; onChange: (v: RoadmapAnswer) => void }) {
  const timeframe = value?.timeframe ?? {};
  const notes = value?.notes ?? {};
  const columns = q.columns ?? [];
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
          <tr>
            <th className="px-3 py-2 text-left font-semibold">Area</th>
            {columns.map((c) => (
              <th key={c.key} className="px-2 py-2 text-center font-semibold">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          {(q.rows ?? []).map((row) => (
            <tr key={row.key} className="align-top">
              <td className="px-3 py-2">
                <div className="font-medium text-slate-900 dark:text-white">{row.label}</div>
                {row.description && <div className="text-xs text-slate-500 dark:text-slate-400">{row.description}</div>}
                <input
                  type="text"
                  className="mt-1.5 block w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                  placeholder="Specific gap / need (optional)"
                  maxLength={1000}
                  value={notes[row.key] ?? ""}
                  onChange={(e) => onChange({ timeframe, notes: { ...notes, [row.key]: e.target.value } })}
                />
              </td>
              {columns.map((c) => (
                <td key={c.key} className="px-2 py-3 text-center">
                  <input
                    type="radio"
                    name={`${q.id}-${row.key}`}
                    checked={timeframe[row.key] === c.key}
                    onChange={() => onChange({ timeframe: { ...timeframe, [row.key]: c.key }, notes })}
                    aria-label={`${row.label}: ${c.label}`}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
