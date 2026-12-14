// src/components/meter/meter.ts

/**
 * The meter: one static measured reading in a known range. The control is a
 * native `<meter>` element, so the platform carries the meter semantics and
 * the low/high/optimum bands; the figure adds a visible value, range and unit
 * beside it. A meter reports a measurement, not progress on a task: use the
 * core progress indicators for task completion.
 */

import { createBase, pipe, withElement, withLifecycle } from "material/core/compose";
import { createSettings, getElementConfig, normalizeData, resolveOptions, type MeterSettings } from "./config";
import type { MeterComponent, MeterConfig, MeterData, MeterOptions } from "./types";

export type { MeterComponent };

interface MeterHost {
  element: HTMLElement;
  getClass: (name: string) => string;
}

interface MeterCore {
  settings: MeterSettings;
  render: () => void;
  update: (next: { data?: MeterData; options?: MeterOptions }) => void;
  setData: (data: MeterData) => void;
  setOptions: (options: MeterOptions) => void;
  getData: () => MeterData;
  getOptions: () => MeterOptions;
  destroy: () => void;
}

const createNode = <K extends keyof HTMLElementTagNameMap>(
  document: Document,
  tag: K,
  className?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
};

const withMeterCore =
  (settings: MeterSettings) =>
  (component: MeterHost): MeterHost & { chart: MeterCore } => {
    const root = component.element;
    const doc = root.ownerDocument;
    let current = settings;
    let destroyed = false;

    const title = createNode(doc, "p", "mtrl-meter__title");
    const summary = createNode(doc, "p", "mtrl-meter__summary");
    const row = createNode(doc, "div", "mtrl-meter__row");
    const control = createNode(doc, "meter", "mtrl-meter__control");
    const readout = createNode(doc, "span", "mtrl-meter__readout");
    const bands = createNode(doc, "span", "mtrl-meter__bands");
    row.append(control, readout);
    root.append(title, summary, row, bands);

    const valueText = (value: number): string => {
      const options = current.options;
      if (options.formatValue) return options.formatValue(value);
      return options.unit ? `${value} ${options.unit}` : String(value);
    };

    const render = (): void => {
      if (destroyed) return;
      const options = current.options;
      const value = current.data.value;
      const clamped = value === null ? null : Math.min(options.max, Math.max(options.min, value));

      root.setAttribute("aria-label", options.ariaLabel);
      title.hidden = !options.title;
      if (options.title) title.textContent = options.title;
      summary.hidden = !options.summary;
      if (options.summary) summary.textContent = options.summary;

      control.setAttribute("min", String(options.min));
      control.setAttribute("max", String(options.max));
      for (const [name, band] of [["low", options.low], ["high", options.high], ["optimum", options.optimum]] as const) {
        if (band === undefined) control.removeAttribute(name);
        else control.setAttribute(name, String(band));
      }
      if (clamped === null) control.removeAttribute("value");
      else control.setAttribute("value", String(clamped));
      control.setAttribute("aria-label", options.ariaLabel);

      const rangeText = options.formatValue
        ? `${options.formatValue(options.min)}–${options.formatValue(options.max)}`
        : `${options.min}–${options.max}${options.unit ? ` ${options.unit}` : ""}`;
      const readoutText = clamped === null ? `No reading of ${rangeText}` : `${valueText(clamped)} of ${rangeText}`;
      readout.textContent = readoutText;
      control.setAttribute("aria-valuetext", readoutText);

      const bandParts: string[] = [];
      if (options.low !== undefined) bandParts.push(`low ${valueText(options.low)}`);
      if (options.high !== undefined) bandParts.push(`high ${valueText(options.high)}`);
      if (options.optimum !== undefined) bandParts.push(`optimal ${valueText(options.optimum)}`);
      bands.textContent = bandParts.length ? `Bands: ${bandParts.join(", ")}` : "";
      bands.hidden = bandParts.length === 0;
    };

    render();

    const api: MeterCore = {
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
        root.replaceChildren();
      },
    };

    return { ...component, chart: api };
  };

const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): MeterComponent => {
    const chart = (component as { chart: MeterCore }).chart;
    const element = (component as { element: HTMLElement }).element;
    // Fluent methods answer with the public API, so calls chain.
    const self = (): MeterComponent => api;
    const api: MeterComponent = {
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

export const createMeter = (config: MeterConfig = {}): MeterComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withMeterCore(settings),
  )(settings as never) as MeterHost & { chart: MeterCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createMeter;
