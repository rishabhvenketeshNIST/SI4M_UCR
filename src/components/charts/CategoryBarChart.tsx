"use client";

export type BarDatum = { key: string; label: string; count: number };

/**
 * Horizontal bar chart, sorted by magnitude. A single sequential hue (the
 * app's own accent blue) rather than a categorical color per bar — this is
 * a magnitude comparison across categories, not an identity/part-to-whole
 * story, so one hue is correct and avoids needing 8+ distinguishable
 * colors for taxonomy dimensions this size. A pie chart at these category
 * counts and label lengths reads poorly — slices become slivers and labels
 * collide — so this is the shared chart for any "count of use cases per
 * category" view (manufacturing sub-domain, business sector, etc.).
 */
export default function CategoryBarChart({ data }: { data: BarDatum[] }) {
  const sorted = [...data].sort((a, b) => b.count - a.count);
  const max = Math.max(1, ...sorted.map((d) => d.count));
  const niceMax = Math.max(1, Math.ceil(max / 5) * 5);

  return (
    <div>
      <div className="space-y-1">
        {sorted.map((d) => {
          const pct = (d.count / niceMax) * 100;
          return (
            <div
              key={d.key}
              className="grid grid-cols-[minmax(0,11rem)_1fr_2.25rem] items-center gap-3 rounded-md px-1.5 py-1 -mx-1.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <span
                className="truncate text-sm text-slate-600 dark:text-slate-300"
                title={`${d.label}: ${d.count} use case${d.count === 1 ? "" : "s"}`}
              >
                {d.label}
              </span>
              <div className="h-[18px] rounded bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-r bg-blue-600 transition-[width] duration-300 dark:bg-blue-400"
                  style={{ width: `${Math.max(pct, d.count > 0 ? 2 : 0)}%` }}
                />
              </div>
              <span className="text-right text-sm font-medium tabular-nums text-slate-700 dark:text-slate-200">
                {d.count}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between border-t border-slate-100 pt-1.5 text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">
        <span>0</span>
        <span>{niceMax} use cases</span>
      </div>
    </div>
  );
}
