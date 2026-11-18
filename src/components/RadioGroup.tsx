"use client";

import type { TaxonomyTerm } from "@/lib/taxonomy";

export default function RadioGroup({
  name,
  terms,
  value,
  onChange,
  columns = 2,
}: {
  name: string;
  terms: TaxonomyTerm[];
  value: string;
  onChange: (next: string) => void;
  columns?: 1 | 2 | 3;
}) {
  const grid = columns === 3 ? "sm:grid-cols-3" : columns === 2 ? "sm:grid-cols-2" : "";
  return (
    <div className={`grid grid-cols-1 gap-2 ${grid}`}>
      {terms.map((term) => {
        const checked = value === term.key;
        return (
          <label
            key={term.key}
            className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors ${
              checked
                ? "border-blue-400 bg-blue-50 dark:border-blue-600 dark:bg-blue-950/40"
                : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            }`}
          >
            <input type="radio" name={name} checked={checked} onChange={() => onChange(term.key)} className="mt-0.5" />
            <span>
              <span className="block">{term.label}</span>
              {term.description && (
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{term.description}</span>
              )}
            </span>
          </label>
        );
      })}
    </div>
  );
}
