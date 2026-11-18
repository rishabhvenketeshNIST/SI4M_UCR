"use client";

import { useEffect, useState } from "react";
import createPlotlyComponent from "react-plotly.js/factory";
// The gl3d-only Plotly bundle — only ever loaded client-side via
// next/dynamic(ssr:false) in UseCase3DPlot.tsx.
import Plotly from "plotly.js-gl3d-dist-min";

const Plot = createPlotlyComponent(Plotly);

export type Bubble3D = {
  x: string; // short axis label
  xFull: string;
  y: string;
  yFull: string;
  z: string;
  zFull: string;
  count: number;
};

/** Fixed category order per axis so the axes are stable and every category
 *  shows even when it has no bubbles yet. */
export type PlotAxes = { x: string[]; y: string[]; z: string[] };

const BLUE_COLORSCALE: [number, string][] = [
  [0, "#cde2fb"],
  [0.5, "#3987e5"],
  [1, "#0d366b"],
];

function useIsDarkMode() {
  const [isDark, setIsDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setIsDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return isDark;
}

export default function UseCase3DPlotInner({ data, axes }: { data: Bubble3D[]; axes: PlotAxes }) {
  const isDark = useIsDarkMode();
  const textColor = isDark ? "#d6d5cc" : "#3f3e3b";
  const gridColor = isDark ? "#3a3a37" : "#d9d8d1";
  const maxCount = Math.max(2, ...data.map((d) => d.count));
  const counts = data.map((d) => d.count);

  const axis = (title: string, categories: string[]) => ({
    title: { text: title, font: { size: 13 } },
    type: "category" as const,
    categoryorder: "array" as const,
    categoryarray: categories,
    tickfont: { size: 11 },
    color: textColor,
    gridcolor: gridColor,
    zerolinecolor: gridColor,
    backgroundcolor: "rgba(0,0,0,0)",
    showspikes: false,
  });

  return (
    <Plot
      data={[
        {
          type: "scatter3d",
          mode: "markers+text",
          x: data.map((d) => d.x),
          y: data.map((d) => d.y),
          z: data.map((d) => d.z),
          text: data.map((d) => String(d.count)),
          textposition: "middle center",
          textfont: { size: 11, color: data.map((d) => (d.count / maxCount > 0.45 ? "#ffffff" : isDark ? "#0b1b33" : "#0d366b")) },
          marker: {
            size: data.map((d) => 16 + Math.sqrt(d.count / maxCount) * 30),
            color: counts,
            colorscale: BLUE_COLORSCALE,
            cmin: 1,
            cmax: maxCount,
            opacity: 0.92,
            line: { color: isDark ? "#1a1a19" : "#ffffff", width: 1.5 },
            colorbar: { title: { text: "Use cases", font: { size: 11 } }, thickness: 10, len: 0.5, tickfont: { size: 10 }, outlinewidth: 0 },
          },
          hovertemplate:
            "<b>%{customdata[0]} use case%{customdata[4]}</b><br>" +
            "Sub-domain: %{customdata[1]}<br>AI type: %{customdata[2]}<br>ISA-95: %{customdata[3]}<extra></extra>",
          customdata: data.map((d) => [d.count, d.xFull, d.yFull, d.zFull, d.count === 1 ? "" : "s"]),
        },
      ]}
      layout={{
        autosize: true,
        margin: { l: 0, r: 0, t: 10, b: 0 },
        paper_bgcolor: "rgba(0,0,0,0)",
        scene: {
          bgcolor: "rgba(0,0,0,0)",
          aspectmode: "manual",
          aspectratio: { x: 1.6, y: 1, z: 0.9 },
          camera: { eye: { x: 1.7, y: -1.9, z: 0.9 }, up: { x: 0, y: 0, z: 1 } },
          xaxis: axis("Manufacturing sub-domain", axes.x),
          yaxis: axis("AI technology type", axes.y),
          zaxis: axis("ISA-95 level", axes.z),
        },
        font: { family: "system-ui, -apple-system, 'Segoe UI', sans-serif", color: textColor, size: 11 },
        showlegend: false,
        hoverlabel: { bgcolor: isDark ? "#1e293b" : "#ffffff", font: { color: isDark ? "#f1f5f9" : "#0f172a" } },
      }}
      config={{ displaylogo: false, responsive: true, modeBarButtonsToRemove: ["toImage"] }}
      style={{ width: "100%", height: "100%" }}
      useResizeHandler
    />
  );
}
