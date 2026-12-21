// src/components/chart/pie.ts
//
// The pie and doughnut chart type: labelled nonnegative slices in one radial
// plot. Slice ids keep their colour slot and hatch for the lifetime of the
// chart; every figure carries a native data table and one keyboard-navigable
// point explorer.

import { createDataTable, createLiveStatus, describePoint, updateDataTable } from "./shared/a11y";
import { guardSeriesPaints } from "./shared/contrast";
import { createLegend } from "./shared/legend";
import { createPointExplorer } from "./shared/navigate";
import { createRadialScale } from "./shared/scale";
import { createHatches, createSvg } from "./shared/svg";
import { createSeriesStyles, type SeriesStyle } from "./shared/theme";
import type { PointDetail } from "./shared/types";
import { positive } from "./config";
import { CHART_EVENTS } from "./constants";
import type {
  ChartFrame,
  ChartRenderer,
  PieChartType,
  PieData,
  PieDetail,
  PieEvents,
  PieOptions,
  PieResolvedOptions,
  PieSlice,
} from "./types";

interface PointRect {
  x: number;
  y: number;
}

const DEFAULT_OPTIONS: PieResolvedOptions = {
  doughnut: false,
  innerRadius: 0.55,
  ariaLabel: "Pie chart",
  legend: true,
  table: true,
  height: 280,
};

const shareValue = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const normalizePieData = (data?: PieData): PieData => {
  const input: readonly PieSlice[] = Array.isArray(data?.slices) ? data.slices : [];
  return {
    slices: input
      .filter((slice) => slice && typeof slice.id === "string" && slice.id !== "")
      .map((slice) => ({
        id: slice.id,
        label: typeof slice.label === "string" && slice.label !== "" ? slice.label : undefined,
        value: shareValue(slice.value),
        unit: typeof slice.unit === "string" && slice.unit !== "" ? slice.unit : undefined,
      })),
  };
};

const resolvePieOptions = (
  patched: PieOptions = {},
  base?: PieResolvedOptions,
): PieResolvedOptions => {
  const prev = base ?? DEFAULT_OPTIONS;
  const ir = patched.innerRadius !== undefined ? Number(patched.innerRadius) : Number.NaN;
  return {
    doughnut: patched.doughnut === undefined ? prev.doughnut : patched.doughnut === true,
    innerRadius: Number.isFinite(ir) && ir >= 0 ? Math.min(0.95, ir) : prev.innerRadius,
    title: patched.title === undefined ? prev.title : patched.title || undefined,
    summary: patched.summary === undefined ? prev.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? prev.ariaLabel : String(patched.ariaLabel) || DEFAULT_OPTIONS.ariaLabel,
    unit: patched.unit === undefined ? prev.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? prev.formatValue,
    legend: patched.legend === undefined ? prev.legend : patched.legend !== false,
    table: patched.table === undefined ? prev.table : patched.table !== false,
    height: positive(patched.height, prev.height),
  };
};

const pieFeature = (frame: ChartFrame<PieData, PieResolvedOptions, PieEvents>): ChartRenderer => {
  const { element: root, legendHost, figure, tableHost, surface } = frame;
  const doc = root.ownerDocument;
  const status = createLiveStatus();
  root.append(status.element);

  const styleIds: string[] = [];
  const stylesFor = (slices: readonly PieSlice[]): SeriesStyle[] => {
    for (const slice of slices) {
      if (!styleIds.includes(slice.id)) styleIds.push(slice.id);
    }
    return createSeriesStyles(styleIds.map((id) => ({ id })));
  };

  Object.assign(surface.margin, { top: 8, right: 8, bottom: 8, left: 8 });
  surface.svg.classList.add("mtrl-chart__plot--pie");

  const tooltip = doc.createElement("div");
  tooltip.className = "mtrl-pie-chart__tooltip";
  tooltip.hidden = true;
  tooltip.setAttribute("role", "tooltip");
  figure.append(tooltip);

  const marker = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 6 }, surface.svg);
  const empty = doc.createElement("p");
  empty.className = "mtrl-pie-chart__empty";
  empty.textContent = "No data to show";
  empty.hidden = true;
  figure.append(empty);

  let rects = new Map<string, PointRect>();
  let shares = new Map<string, number>();
  let table: HTMLTableElement | null = null;

  const positionTooltip = (detail: PointDetail): void => {
    const rect = rects.get(detail.id);
    if (!rect) {
      tooltip.hidden = true;
      return;
    }
    const options = frame.getOptions();
    tooltip.hidden = false;
    tooltip.style.left = `${Math.round(surface.margin.left + rect.x)}px`;
    tooltip.style.top = `${Math.round(surface.margin.top + rect.y)}px`;
    tooltip.textContent = describePoint(detail, {
      unit: detail.unit ?? options.unit,
      format: options.formatValue,
    });
  };

  const pointPayload = (detail: PointDetail): PieDetail => ({
    ...detail,
    share: shares.get(detail.id) ?? 0,
  });

  const explorer = createPointExplorer({
    root,
    points: [],
    marker,
    status,
    tooltip,
    label: frame.getOptions().ariaLabel,
    onChange: (detail) => {
      positionTooltip(detail);
      frame.emit(CHART_EVENTS.POINT_FOCUS, pointPayload(detail));
    },
    onActivate: (detail) => {
      frame.emit(CHART_EVENTS.POINT_ACTIVATE, pointPayload(detail));
    },
    onDismiss: () => {
      tooltip.hidden = true;
    },
  });

  const slices = (): readonly PieSlice[] => frame.getData().slices;
  const labelOf = (slice: PieSlice): string => slice.label ?? slice.id;

  const draw = (): void => {
    const options = frame.getOptions();
    const width = surface.plotWidth;
    const height = surface.plotHeight;
    surface.plot.replaceChildren();
    surface.svg.querySelectorAll("defs").forEach((node) => node.remove());
    rects = new Map();
    shares = new Map();
    const entries = slices();
    const total = entries.reduce((sum, slice) => sum + slice.value, 0);
    if (width <= 0 || height <= 0) {
      explorer.setPoints([]);
      return;
    }
    if (total <= 0) {
      empty.hidden = false;
      explorer.setPoints([]);
      tooltip.hidden = true;
      return;
    }
    empty.hidden = true;

    const ids = new Set(entries.map((slice) => slice.id));
    const styles = stylesFor(entries).filter((style) => ids.has(style.id));
    const styleOf = (id: string): SeriesStyle | undefined => styles.find((style) => style.id === id);
    const hatches = createHatches(surface.svg, styles);
    const paintOf = (id: string): string => hatches.get(id) ?? styleOf(id)?.color ?? "currentColor";
    const outer = Math.max(0, Math.min(width, height) / 2 - 4);
    const inner = options.doughnut ? outer * Math.min(0.95, Math.max(0, options.innerRadius)) : 0;
    const radial = createRadialScale({
      width,
      height,
      outerRadius: outer,
      innerRadius: inner,
      domain: [0, total],
      startAngle: -Math.PI / 2,
      endAngle: -Math.PI / 2 + Math.PI * 2,
    });

    let cursor = 0;
    const points: { id: string; seriesId?: string; label: string; value: number | null; unit?: string; x: number; y: number }[] = [];
    for (const slice of entries) {
      if (slice.value <= 0) continue;
      const start = radial.angle(cursor);
      cursor += slice.value;
      const end = radial.angle(cursor);
      const path = createSvg("path", {
        class: "mtrl-chart__mark mtrl-chart__mark--slice",
        d: radial.arc(start, end, inner, outer),
        fill: paintOf(slice.id),
        "data-slice": slice.id,
        "data-value": slice.value,
        "data-hatch": styleOf(slice.id)?.hatch ?? "none",
        "data-paint": paintOf(slice.id),
      }, surface.plot);
      const mid = (start + end) / 2;
      const [x, y] = radial.point(mid, inner + (outer - inner) / 2);
      path.addEventListener("pointerenter", (event) => {
        const pointerType = (event as PointerEvent).pointerType;
        explorer.point(slice.id, pointerType === "touch" ? "touch" : "pointer");
      });
      path.addEventListener("click", () => explorer.activate(slice.id));
      rects.set(slice.id, { x, y });
      shares.set(slice.id, slice.value / total);
      points.push({
        id: slice.id,
        label: labelOf(slice),
        value: slice.value,
        unit: slice.unit ?? options.unit,
        x: surface.margin.left + x,
        y: surface.margin.top + y,
      });
    }
    explorer.setPoints(points);
    const active = explorer.getActive();
    if (active && !tooltip.hidden) positionTooltip({ ...active, source: "keyboard" });

    const flagged = new Set(
      guardSeriesPaints(root, styles, { surface: getComputedStyle(root).backgroundColor, threshold: 3 })
        .filter((e) => e.definition)
        .map((e) => e.id),
    );
    for (const mark of surface.plot.querySelectorAll<SVGElement>(".mtrl-chart__mark")) {
      mark.classList.toggle("mtrl-chart__mark--definition", flagged.has(mark.getAttribute("data-slice") ?? ""));
    }
  };

  const renderLegend = (styles: SeriesStyle[]): void => {
    legendHost.replaceChildren();
    if (!frame.getOptions().legend) {
      legendHost.hidden = true;
      return;
    }
    legendHost.hidden = false;
    const labels = new Map(slices().map((slice) => [slice.id, labelOf(slice)]));
    const legend = createLegend(styles, { label: (style) => labels.get(style.id) ?? style.id });
    legendHost.append(legend.element);
  };

  const renderTable = (): void => {
    const options = frame.getOptions();
    if (!options.table) {
      tableHost.replaceChildren();
      tableHost.hidden = true;
      table = null;
      return;
    }
    tableHost.hidden = false;
    const model = {
      caption: options.title ?? options.ariaLabel,
      rowHeader: "Slice",
      series: [{ id: "value", label: "Value" }],
      rows: slices().map((slice) => ({
        id: slice.id,
        label: labelOf(slice),
        cells: { value: slice.value },
      })),
      unit: options.unit,
      format: options.formatValue,
    };
    if (table) updateDataTable(table, model);
    else {
      table = createDataTable(model);
      tableHost.append(table);
    }
  };

  return {
    render() {
      const options = frame.getOptions();
      root.classList.toggle("mtrl-pie-chart--doughnut", options.doughnut);

      const styles = stylesFor(slices()).filter((style) =>
        slices().some((slice) => slice.id === style.id));
      renderLegend(styles);
      renderTable();

      frame.sizeSurface(280);
      draw();
    },
    destroy() {
      explorer.destroy();
      status.destroy();
    },
  };
};

export const chartPie: PieChartType = {
  name: "pie",
  className: "mtrl-chart--pie",
  legacyClassName: "mtrl-pie-chart",
  defaults: DEFAULT_OPTIONS,
  normalizeData: normalizePieData,
  resolveOptions: resolvePieOptions,
  feature: pieFeature,
};
