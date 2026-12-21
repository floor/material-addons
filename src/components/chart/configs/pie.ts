// src/components/chart/configs/pie.ts
// Moved unchanged from src/components/pie-chart/config.ts.

import type { PieData, PieOptions, PieResolvedOptions, PieSlice } from "../types";

const shareValue = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

export function normalizeData(data: PieData | undefined): PieData {
  const input: readonly PieSlice[] = Array.isArray(data?.slices) ? data.slices : [];
  const slices = input
    .filter((slice) => slice && typeof slice.id === "string" && slice.id !== "")
    .map((slice) => ({
      id: slice.id,
      label: typeof slice.label === "string" && slice.label !== "" ? slice.label : undefined,
      value: shareValue(slice.value),
      unit: typeof slice.unit === "string" && slice.unit !== "" ? slice.unit : undefined,
    }));
  return { slices };
}

export function resolveOptions(patched: PieOptions = {}, base?: PieResolvedOptions): PieResolvedOptions {
  const previous = base ?? {
    doughnut: false,
    innerRadius: 0.55,
    ariaLabel: "Pie chart",
    legend: true,
    table: true,
    height: 280,
  };
  const fraction = (value: unknown, fallback: number): number => {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? Math.min(0.95, number) : fallback;
  };
  return {
    doughnut: patched.doughnut === undefined ? previous.doughnut : patched.doughnut === true,
    innerRadius: patched.innerRadius === undefined ? previous.innerRadius : fraction(patched.innerRadius, previous.innerRadius),
    title: patched.title === undefined ? previous.title : patched.title || undefined,
    summary: patched.summary === undefined ? previous.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? previous.ariaLabel : String(patched.ariaLabel) || "Pie chart",
    unit: patched.unit === undefined ? previous.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? previous.formatValue,
    legend: patched.legend === undefined ? previous.legend : patched.legend !== false,
    table: patched.table === undefined ? previous.table : patched.table !== false,
    height: patched.height === undefined
      ? previous.height
      : (Number.isFinite(Number(patched.height)) && Number(patched.height) > 0 ? Number(patched.height) : previous.height),
  };
}
