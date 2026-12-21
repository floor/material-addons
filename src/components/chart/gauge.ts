// src/components/chart/gauge.ts
//
// The gauge chart type: one reading on an explicit bounds scale, drawn as a
// value arc over a track with visible value, range and threshold text.

import { createRadialScale } from "./shared/scale";
import { createSvg } from "./shared/svg";
import { finiteValue, positive } from "./config";
import type {
  ChartFrame,
  ChartRenderer,
  GaugeChartType,
  GaugeData,
  GaugeEvents,
  GaugeOptions,
  GaugeResolvedOptions,
} from "./types";

const START_ANGLE = Math.PI * 0.75;
const END_ANGLE = Math.PI * 2.25;

const DEFAULT_OPTIONS: GaugeResolvedOptions = {
  min: 0,
  max: 100,
  ariaLabel: "Gauge",
  thresholds: [],
  height: 200,
  table: false,
};

const normalizeGaugeData = (data?: GaugeData): GaugeData => ({
  value: finiteValue(data?.value),
});

const resolveGaugeOptions = (
  patched: GaugeOptions = {},
  base?: GaugeResolvedOptions,
): GaugeResolvedOptions => {
  const prev = base ?? DEFAULT_OPTIONS;
  let min = patched.min === undefined ? prev.min : finiteValue(patched.min);
  let max = patched.max === undefined ? prev.max : finiteValue(patched.max);
  if (min === null || max === null || max <= min) {
    min = 0;
    max = 100;
  }
  const low = min;
  const high = max;
  const thresholds = patched.thresholds === undefined
    ? prev.thresholds
    : (Array.isArray(patched.thresholds)
      ? [...new Set(patched.thresholds.map(finiteValue))]
        .filter((v): v is number => v !== null && v >= low && v <= high)
        .sort((a, b) => a - b)
      : []);
  return {
    ...prev,
    ...patched,
    min: low,
    max: high,
    ariaLabel: patched.ariaLabel ? String(patched.ariaLabel) : prev.ariaLabel,
    thresholds,
    height: positive(patched.height, prev.height),
    table: false,
  };
};

const gaugeFeature = (frame: ChartFrame<GaugeData, GaugeResolvedOptions, GaugeEvents>): ChartRenderer => {
  const { surface } = frame;
  Object.assign(surface.margin, { top: 8, right: 8, bottom: 8, left: 8 });
  surface.svg.classList.add("mtrl-chart__plot--gauge");

  const draw = (): void => {
    const width = surface.plotWidth;
    const height = surface.plotHeight;
    surface.plot.replaceChildren();
    surface.svg.querySelectorAll("defs").forEach((node) => node.remove());
    const options = frame.getOptions();
    const { min, max } = options;
    const value = frame.getData().value;
    const clamped = value === null ? null : Math.min(max, Math.max(min, value));

    const fmt = (input: number): string => (options.formatValue ? options.formatValue(input) : String(input));
    const unitSuffix = options.unit ? ` ${options.unit}` : "";
    const valueText = clamped === null
      ? "—"
      : (options.formatValue ? options.formatValue(clamped) : `${clamped}${unitSuffix}`);
    const rangeText = options.formatValue
      ? `${fmt(min)} – ${fmt(max)}`
      : `${min} – ${max}${unitSuffix}`;
    const thresholdText = options.thresholds.length
      ? `${options.thresholds.map(fmt).join(", ")}${options.formatValue ? "" : unitSuffix}`
      : "";
    surface.svg.setAttribute("aria-label", [
      options.ariaLabel,
      valueText,
      `range ${rangeText}`,
      thresholdText ? `thresholds ${thresholdText}` : "",
    ].filter(Boolean).join(". ") + ".");

    if (width <= 0 || height <= 0) return;
    const radius = Math.min(width, height) / 2 - 10;
    if (radius <= 0) return;
    const thickness = Math.max(8, radius * 0.24);
    const inner = radius - thickness / 2;
    const outer = radius + thickness / 2;
    const radial = createRadialScale({
      width,
      height,
      innerRadius: inner,
      outerRadius: outer,
      domain: [min, max],
      startAngle: START_ANGLE,
      endAngle: END_ANGLE,
    });
    const start = radial.angle(min);
    const end = radial.angle(max);
    createSvg("path", { class: "mtrl-gauge__track", d: radial.arc(start, end, inner, outer) }, surface.plot);
    if (clamped !== null && max > min && clamped > min) {
      createSvg("path", { class: "mtrl-gauge__value", d: radial.arc(start, radial.angle(clamped), inner, outer) }, surface.plot);
    }
    for (const threshold of options.thresholds) {
      const at = radial.angle(threshold);
      const [x1, y1] = radial.point(at, inner - 2);
      const [x2, y2] = radial.point(at, outer + 2);
      createSvg("line", { class: "mtrl-gauge__threshold", x1, y1, x2, y2 }, surface.plot);
    }

    const centerY = height / 2;
    const valueNode = createSvg("text", { class: "mtrl-gauge__value-text", x: width / 2, y: centerY, "text-anchor": "middle" }, surface.plot);
    valueNode.textContent = valueText;
    const rangeNode = createSvg("text", { class: "mtrl-gauge__range-text", x: width / 2, y: centerY + 22, "text-anchor": "middle" }, surface.plot);
    rangeNode.textContent = rangeText;
    if (thresholdText) {
      const thresholdNode = createSvg("text", { class: "mtrl-gauge__threshold-text", x: width / 2, y: centerY + 40, "text-anchor": "middle" }, surface.plot);
      thresholdNode.textContent = `Thresholds ${thresholdText}`;
    }
  };

  return {
    render() {
      frame.sizeSurface(160);
      draw();
    },
    destroy() {},
  };
};

export const chartGauge: GaugeChartType = {
  name: "gauge",
  className: "mtrl-chart--gauge",
  legacyClassName: "mtrl-gauge",
  defaults: DEFAULT_OPTIONS,
  normalizeData: normalizeGaugeData,
  resolveOptions: resolveGaugeOptions,
  feature: gaugeFeature,
};
