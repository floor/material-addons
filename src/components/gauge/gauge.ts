// src/components/gauge/gauge.ts

/**
 * The gauge: one reading on an explicit bounds scale, drawn as a value arc
 * over a track. The value is printed with its unit, the range is printed, and
 * any thresholds are marked on the track and printed, so the visible text is a
 * complete alternative to the geometry. The chart is not interactive and
 * programmatic updates emit nothing.
 */

import { createBase, pipe, withElement, withLifecycle } from "material/core/compose";
import { createRadialScale } from "../chart/shared/scale";
import { createPlotSurface, createSvg } from "../chart/shared/svg";
import { GAUGE_DEFAULTS } from "./constants";
import { createSettings, getElementConfig, normalizeData, resolveOptions, type GaugeSettings } from "./config";
import type { GaugeComponent, GaugeConfig, GaugeData, GaugeOptions } from "./types";

export type { GaugeComponent };

interface GaugeHost {
  element: HTMLElement;
  getClass: (name: string) => string;
}

interface GaugeCore {
  settings: GaugeSettings;
  render: () => void;
  update: (next: { data?: GaugeData; options?: GaugeOptions }) => void;
  setData: (data: GaugeData) => void;
  setOptions: (options: GaugeOptions) => void;
  getData: () => GaugeData;
  getOptions: () => GaugeOptions;
  destroy: () => void;
}

const element = <K extends keyof HTMLElementTagNameMap>(
  document: Document,
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
};

const withGaugeCore =
  (settings: GaugeSettings) =>
  (component: GaugeHost): GaugeHost & { chart: GaugeCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let destroyed = false;

    const title = element(doc, "h3", "mtrl-chart__title");
    const summary = element(doc, "p", "mtrl-chart__summary");
    const figure = element(doc, "div", "mtrl-chart__figure");
    root.append(title, summary, figure);

    const surface = createPlotSurface(figure, {
      margin: { ...GAUGE_DEFAULTS.MARGIN },
      decorative: false,
    });
    surface.svg.classList.add("mtrl-chart__plot--gauge");

    const draw = (): void => {
      const width = surface.plotWidth;
      const height = surface.plotHeight;
      surface.plot.replaceChildren();
      surface.svg.querySelectorAll("defs").forEach((node) => node.remove());
      const options = current.options;
      const min = options.min;
      const max = options.max;
      const value = current.data.value;
      const clamped = value === null ? null : Math.min(max, Math.max(min, value));

      const rawValue = clamped === null ? "—" : String(clamped);
      const format = (input: number): string => (options.formatValue ? options.formatValue(input) : String(input));
      const valueText = clamped === null
        ? "—"
        : (options.formatValue ? options.formatValue(clamped) : (options.unit ? `${rawValue} ${options.unit}` : rawValue));
      const rangeText = options.formatValue
        ? `${format(min)} – ${format(max)}`
        : `${min} – ${max}${options.unit ? ` ${options.unit}` : ""}`;
      const thresholdText = options.thresholds.length
        ? `${options.thresholds.map((threshold) => format(threshold)).join(", ")}${options.formatValue ? "" : (options.unit ? ` ${options.unit}` : "")}`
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
        startAngle: GAUGE_DEFAULTS.START_ANGLE,
        endAngle: GAUGE_DEFAULTS.END_ANGLE,
      });
      const start = radial.angle(min);
      const end = radial.angle(max);
      createSvg("path", {
        class: "mtrl-gauge__track",
        d: radial.arc(start, end, inner, outer),
      }, surface.plot);
      if (clamped !== null && max > min && clamped > min) {
        const valueAngle = radial.angle(clamped);
        createSvg("path", {
          class: "mtrl-gauge__value",
          d: radial.arc(start, valueAngle, inner, outer),
        }, surface.plot);
      }
      for (const threshold of options.thresholds) {
        const at = radial.angle(threshold);
        const [x1, y1] = radial.point(at, inner - 2);
        const [x2, y2] = radial.point(at, outer + 2);
        createSvg("line", {
          class: "mtrl-gauge__threshold",
          x1, y1, x2, y2,
        }, surface.plot);
      }

      const centerY = height / 2;
      const valueNode = createSvg("text", {
        class: "mtrl-gauge__value-text", x: width / 2, y: centerY, "text-anchor": "middle",
      }, surface.plot);
      valueNode.textContent = valueText;
      const rangeNode = createSvg("text", {
        class: "mtrl-gauge__range-text", x: width / 2, y: centerY + 22, "text-anchor": "middle",
      }, surface.plot);
      rangeNode.textContent = rangeText;
      if (thresholdText) {
        const thresholdNode = createSvg("text", {
          class: "mtrl-gauge__threshold-text", x: width / 2, y: centerY + 40, "text-anchor": "middle",
        }, surface.plot);
        thresholdNode.textContent = `Thresholds ${thresholdText}`;
      }
    };

    const render = (): void => {
      if (destroyed) return;
      const options = current.options;
      root.setAttribute("aria-label", options.ariaLabel);
      title.hidden = !options.title;
      if (options.title) title.textContent = options.title;
      summary.hidden = !options.summary;
      if (options.summary) summary.textContent = options.summary;
      figure.style.height = `${options.height}px`;
      surface.svg.removeAttribute("aria-hidden");
      surface.svg.setAttribute("role", "img");
      const box = figure.getBoundingClientRect();
      const width = Math.max(160, Math.round(box.width || figure.clientWidth || 0));
      surface.setSize(width, options.height);
      draw();
    };

    const observer = surface.observe(() => render());

    render();

    const api: GaugeCore = {
      get settings() {
        return current;
      },
      render,
      update(next) {
        current = {
          ...current,
          data: next.data !== undefined ? normalizeData(next.data) : current.data,
          options: next.options !== undefined ? resolveOptions(next.options, current.options) : current.options,
        };
        render();
      },
      setData(data) {
        current = { ...current, data: normalizeData(data) };
        render();
      },
      setOptions(options) {
        current = { ...current, options: resolveOptions(options, current.options) };
        render();
      },
      getData: () => current.data,
      getOptions: () => current.options,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        observer();
        surface.destroy();
        root.replaceChildren();
      },
    };

    return { ...component, chart: api };
  };

const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): GaugeComponent => {
    const chart = (component as { chart: GaugeCore }).chart;
    const element = (component as { element: HTMLElement }).element;
    // Fluent methods answer with the public API, so calls chain.
    const self = (): GaugeComponent => api;
    const api: GaugeComponent = {
      element: element as HTMLElement,
      update: (next) => {
        chart.update(next);
        return self();
      },
      setData: (data) => {
        chart.setData(data);
        return self();
      },
      setOptions: (options) => {
        chart.setOptions(options);
        return self();
      },
      getData: chart.getData,
      getOptions: chart.getOptions,
      destroy: () => {
        chart.destroy();
      },
    };
    return api;
  };

export const createGauge = (config: GaugeConfig = {}): GaugeComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withGaugeCore(settings),
  )(settings as never) as GaugeHost & { chart: GaugeCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createGauge;
