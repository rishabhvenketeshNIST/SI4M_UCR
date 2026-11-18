"use client";

import { useMemo } from "react";
import type { TaxonomyTerm } from "@/lib/taxonomy";

const inputClass =
  "block w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm shadow-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900";

/**
 * Checkbox group + a single "Other: ___" free-text box, matching the form's
 * "Check all that apply" + Other pattern. `value` is one flat string array
 * that may contain both canonical taxonomy keys and one arbitrary free-text
 * entry (whatever was typed into Other) — the component tells them apart by
 * whether an entry matches a known term key, so the parent only needs to
 * hold a single array per field, matching how it's ultimately stored.
 */
export default function CheckboxGroupWithOther({
  terms,
  value,
  onChange,
  allowOther = true,
  columns = 2,
}: {
  terms: TaxonomyTerm[];
  value: string[];
  onChange: (next: string[]) => void;
  allowOther?: boolean;
  columns?: 1 | 2;
}) {
  const termKeys = useMemo(() => new Set(terms.map((t) => t.key)), [terms]);
  const selectedKeys = value.filter((v) => termKeys.has(v));
  const otherValue = value.find((v) => !termKeys.has(v)) ?? "";

  function toggle(key: string) {
    const next = selectedKeys.includes(key) ? selectedKeys.filter((k) => k !== key) : [...selectedKeys, key];
    onChange(otherValue ? [...next, otherValue] : next);
  }

  function setOther(text: string) {
    onChange(text ? [...selectedKeys, text] : selectedKeys);
  }

  return (
    <div className="space-y-3">
      <div className={`grid grid-cols-1 gap-2 ${columns === 2 ? "sm:grid-cols-2" : ""}`}>
        {terms.map((term) => {
          const checked = selectedKeys.includes(term.key);
          return (
            <label
              key={term.key}
              className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors ${
                checked
                  ? "border-blue-400 bg-blue-50 dark:border-blue-600 dark:bg-blue-950/40"
                  : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              }`}
            >
              <input type="checkbox" checked={checked} onChange={() => toggle(term.key)} className="mt-0.5" />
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
      {allowOther && (
        <div className="flex items-center gap-2">
          <label className="shrink-0 text-sm text-slate-500 dark:text-slate-400">Other:</label>
          <input
            type="text"
            value={otherValue}
            onChange={(e) => setOther(e.target.value)}
            placeholder="Please specify"
            maxLength={200}
            className={inputClass}
          />
        </div>
      )}
    </div>
  );
}
