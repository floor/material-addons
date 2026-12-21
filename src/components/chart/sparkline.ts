// src/components/chart/sparkline.ts
//
// The sparkline chart type: one compact series drawn as a line (or filled
// area) with no axes. Points keep a stable id, a null value breaks the line,
// and the native table, tooltip and keyboard point explorer match the larger
// charts.

import { createDataTable, createLiveStatus, describePoint, updateDataTable } from "./shared/a11y";
import { guardSeriesPaints } from "./shared/contrast";
import { createPointExplorer } from "./shared/navigate";
import { createLinearScale } from "./shared/scale";
import { createHatches, createSvg } from "./shared/svg";
import { createSeriesStyles } from "./shared/theme";
import type { PointDetail } from "./shared/types";
import { finiteValue, positive } from "./config";
import { CHART_EVENTS } from "./constants";
import type {
  ChartFrame,
  ChartRenderer,
  SparklineChartType,
  SparklineData,
  SparklineEvents,
  SparklineOptions,
  SparklinePoint,
  SparklineResolvedOptions,
} from "./types";

interface PointRect {
  x: number;
  y: number;
}

const DEFAULT_OPTIONS: SparklineResolvedOptions = {
  area: false,
  ariaLabel: "Sparkline",
  table: true,
  height: 48,
  includeZero: false,
};

const normalizeSparklineData = (data?: SparklineData): SparklineData => {
  const input: readonly SparklinePoint[] = Array.isArray(data?.points) ? data.points : [];
  return {
    points: input
      .filter((point) => point && typeof point === "object")
      .map((point, index) => ({
        id: typeof point.id === "string" && point.id !== "" ? point.id : `point:${index}`,
        value: finiteValue(point.value),
        label: typeof point.label === "string" && point.label !== "" ? point.label : undefined,
      })),
  };
};

const resolveSparklineOptions = (
  patched: SparklineOptions = {},
  base?: SparklineResolvedOptions,
): SparklineResolvedOptions => {
  const prev = base ?? DEFAULT_OPTIONS;
  const domain = patched.domain === undefined
    ? prev.domain
    : (Array.isArray(patched.domain) && patched.domain.length === 2 && patched.domain.every(Number.isFinite)
      ? [patched.domain[0], patched.domain[1]] as const
      : undefined);
  return {
    area: patched.area === undefined ? prev.area : patched.area === true,
    title: patched.title === undefined ? prev.title : patched.title || undefined,
    summary: patched.summary === undefined ? prev.summary : patched.summary || undefined,
    ariaLabel: patched.ariaLabel === undefined ? prev.ariaLabel : String(patched.ariaLabel) || DEFAULT_OPTIONS.ariaLabel,
    unit: patched.unit === undefined ? prev.unit : patched.unit || undefined,
    formatValue: patched.formatValue ?? prev.formatValue,
    table: patched.table === undefined ? prev.table : patched.table !== false,
    height: positive(patched.height, prev.height),
    includeZero: patched.includeZero === undefined ? prev.includeZero : patched.includeZero !== false,
    domain,
  };
};

const sparklineFeature = (
  frame: ChartFrame<SparklineData, SparklineResolvedOptions, SparklineEvents>,
): ChartRenderer => {
  const { element: root, figure, tableHost, surface } = frame;
  const doc = root.ownerDocument;
  const status = createLiveStatus();
  root.append(status.element);

  const styles = createSeriesStyles([{ id: "sparkline" }]);
  const style = styles[0];

  Object.assign(surface.margin, { top: 6, right: 6, bottom: 6, left: 6 });
  surface.svg.classList.add("mtrl-chart__plot--sparkline");

  const tooltip = doc.createElement("div");
  tooltip.className = "mtrl-sparkline__tooltip";
  tooltip.hidden = true;
  tooltip.setAttribute("role", "tooltip");
  figure.append(tooltip);

  const marker = createSvg("circle", { class: "mtrl-chart__focus", hidden: "", r: 4 }, surface.svg);

  let rects = new Map<string, PointRect>();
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

  const explorer = createPointExplorer({
    root,
    points: [],
    marker,
    status,
    tooltip,
    label: frame.getOptions().ariaLabel,
    onChange: (detail) => {
      positionTooltip(detail);
      frame.emit(CHART_EVENTS.POINT_FOCUS, detail);
    },
    onActivate: (detail) => {
      frame.emit(CHART_EVENTS.POINT_ACTIVATE, detail);
    },
    onDismiss: () => {
      tooltip.hidden = true;
    },
  });

  const labelOf = (point: SparklinePoint, index: number): string => point.label ?? String(index + 1);

  const draw = (): void => {
    const options = frame.getOptions();
    const width = surface.plotWidth;
    const height = surface.plotHeight;
    surface.plot.replaceChildren();
    surface.svg.querySelectorAll("defs").forEach((node) => node.remove());
    rects = new Map();
    if (width <= 0 || height <= 0) {
      explorer.setPoints([]);
      return;
    }

    const points = frame.getData().points;
    const count = points.length;
    const xOf = (index: number): number => (count <= 1 ? width / 2 : (index / (count - 1)) * width);
    let min = Infinity;
    let max = -Infinity;
    for (const point of points) {
      if (point.value === null) continue;
      if (point.value < min) min = point.value;
      if (point.value > max) max = point.value;
    }
    if (!Number.isFinite(min)) { min = 0; max = 1; }
    const domain = options.domain ?? [min, max];
    const valueScale = createLinearScale(domain, [height, 0], {
      includeZero: options.domain ? false : options.includeZero,
    });

    interface Step { index: number; point: SparklinePoint; at: number; y: number }
    const segments: Step[][] = [];
    let run: Step[] = [];
    points.forEach((point, index) => {
      if (point.value === null) {
        if (run.length) segments.push(run);
        run = [];
        return;
      }
      const at = xOf(index);
      const y = valueScale(point.value);
      if (!Number.isFinite(at) || !Number.isFinite(y)) return;
      run.push({ index, point, at, y });
    });
    if (run.length) segments.push(run);

    const hatches = options.area ? createHatches(surface.svg, styles) : new Map<string, string | null>();
    const fill = hatches.get(style.id) ?? style.color;
    if (options.area) {
      for (const segment of segments) {
        const d = [
          `M ${segment[0].at} ${height}`,
          ...segment.map((step) => `L ${step.at} ${step.y}`),
          `L ${segment[segment.length - 1].at} ${height}`,
          "Z",
        ].join(" ");
        const path = createSvg("path", {
          class: "mtrl-chart__mark mtrl-chart__mark--area",
          d,
          fill,
          "data-series": style.id,
          "data-hatch": style.hatch,
          "data-paint": fill,
        }, surface.plot);
        path.style.setProperty("--mtrl-sparkline-stroke", style.color);
      }
    }

    const d = segments
      .map((segment) => segment.map((step, at) => `${at === 0 ? "M" : "L"} ${step.at} ${step.y}`).join(" "))
      .join(" ");
    if (d) {
      const path = createSvg("path", {
        class: "mtrl-chart__mark mtrl-chart__mark--line",
        d,
        fill: "none",
        "data-series": style.id,
        "data-dash": style.dash ?? "solid",
        "data-segments": segments.length,
      }, surface.plot);
      path.style.setProperty("--mtrl-sparkline-stroke", style.color);
      if (style.dash) path.setAttribute("stroke-dasharray", style.dash);
    }

    const explorerPoints: { id: string; label: string; value: number | null; unit?: string; x: number; y: number }[] = [];
    for (const segment of segments) {
      for (const step of segment) {
        const pointId = step.point.id ?? `point:${step.index}`;
        const dot = createSvg("circle", {
          class: "mtrl-chart__dot",
          cx: step.at,
          cy: step.y,
          r: 3,
          fill,
          stroke: "transparent",
          "stroke-width": 8,
          "data-point": pointId,
        }, surface.plot);
        dot.addEventListener("pointerenter", (event) => {
          const pointerType = (event as PointerEvent).pointerType;
          explorer.point(pointId, pointerType === "touch" ? "touch" : "pointer");
        });
        dot.addEventListener("click", () => explorer.activate(pointId));
        rects.set(pointId, { x: step.at, y: step.y });
        explorerPoints.push({
          id: pointId,
          label: labelOf(step.point, step.index),
          value: step.point.value,
          unit: options.unit,
          x: surface.margin.left + step.at,
          y: surface.margin.top + step.y,
        });
      }
    }
    explorer.setPoints(explorerPoints);
    const active = explorer.getActive();
    if (active && !tooltip.hidden) positionTooltip({ ...active, source: "keyboard" });

    const guarded = guardSeriesPaints(root, styles, { surface: getComputedStyle(root).backgroundColor, threshold: 3 });
    if (guarded[0]?.definition) {
      for (const mark of surface.plot.querySelectorAll<SVGElement>(".mtrl-chart__mark")) {
        mark.classList.add("mtrl-chart__mark--definition");
      }
    }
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
      rowHeader: "Point",
      series: [{ id: "value", label: "Value" }],
      rows: frame.getData().points.map((point, index) => ({
        id: point.id ?? `point:${index}`,
        label: labelOf(point, index),
        cells: { value: point.value },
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
      renderTable();
      frame.sizeSurface(120);
      draw();
    },
    destroy() {
      explorer.destroy();
      status.destroy();
    },
  };
};

export const chartSparkline: SparklineChartType = {
  name: "sparkline",
  className: "mtrl-chart--sparkline",
  legacyClassName: "mtrl-sparkline",
  defaults: DEFAULT_OPTIONS,
  normalizeData: normalizeSparklineData,
  resolveOptions: resolveSparklineOptions,
  feature: sparklineFeature,
};
