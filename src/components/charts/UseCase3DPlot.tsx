"use client";

import dynamic from "next/dynamic";
import type { Bubble3D, PlotAxes } from "./UseCase3DPlotInner";

// Plotly touches `window` at module-load time, so the actual chart can only
// ever run client-side — ssr:false skips it during the server render.
const Inner = dynamic(() => import("./UseCase3DPlotInner"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-slate-400 dark:text-slate-500">Loading 3D plot…</div>,
});

export default function UseCase3DPlot({ data, axes }: { data: Bubble3D[]; axes: PlotAxes }) {
  if (data.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-center text-sm text-slate-400 dark:text-slate-500">
        No published use cases yet with a manufacturing sub-domain, AI technology type, and ISA-95 level to plot.
      </div>
    );
  }
  return <Inner data={data} axes={axes} />;
}
