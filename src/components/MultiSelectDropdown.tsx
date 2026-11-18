"use client";

import { useEffect, useRef, useState } from "react";
import type { TaxonomyTerm } from "@/lib/taxonomy";

/** A "Label (N)" button that opens a checkbox popover — lets a filter
 *  dimension match ANY of several selected values (e.g. Sub-Domain:
 *  Quality Control OR Maintenance), rather than only one at a time. */
export default function MultiSelectDropdown({
  label,
  terms,
  value,
  onChange,
}: {
  label: string;
  terms: TaxonomyTerm[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function toggle(key: string) {
    onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key]);
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm shadow-sm ${
          value.length > 0
            ? "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-700 dark:bg-blue-950 dark:text-blue-200"
            : "border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        }`}
      >
        <span className="truncate">
          {label}
          {value.length > 0 && ` (${value.length})`}
        </span>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="shrink-0 opacity-60">
          <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="absolute z-20 mt-1 max-h-72 w-72 overflow-auto rounded-md border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="mb-1 flex items-center justify-between border-b border-slate-100 px-1 pb-1.5 dark:border-slate-800">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
            {value.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
              >
                Clear
              </button>
            )}
          </div>
          {terms.map((term) => (
            <label
              key={term.key}
              className="flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
              title={term.description}
            >
              <input type="checkbox" className="mt-0.5" checked={value.includes(term.key)} onChange={() => toggle(term.key)} />
              <span>{term.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
