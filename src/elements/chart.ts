// src/elements/chart.ts
//
// The <m-chart> custom element. Callers pass the chart types they want once in
// `defineChart({ types: [chartBar, chartLine] })`, so unused types stay out of
// the bundle.

import { defineElement, type DefineOptions, type ElementSpec } from "material/elements";
import { createChart } from "../components/chart";
import type { AnyChartType, ChartComponent } from "../components/chart";

export interface DefineChartOptions extends DefineOptions {
  /** The chart types this tag can render (e.g. `[chartBar, chartLine]`). */
  types: readonly AnyChartType[];
}

export type ChartElementEventMap = {
  pointfocus: CustomEvent<unknown>;
  pointactivate: CustomEvent<unknown>;
};

export const chartElementEventNames = ["pointfocus", "pointactivate"] as const;

export interface ChartElement extends HTMLElement {
  type: string;
  data: unknown;
  options: Record<string, unknown>;
  update(next: { data?: unknown; options?: Record<string, unknown> }): ChartElement;
  setData(data: unknown): ChartElement;
  setOptions(options: Record<string, unknown>): ChartElement;
  getData(): unknown;
  getOptions(): Record<string, unknown>;
  addEventListener<K extends keyof ChartElementEventMap>(
    type: K,
    listener: (this: ChartElement, event: ChartElementEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener<K extends keyof HTMLElementEventMap>(
    type: K,
    listener: (this: ChartElement, event: HTMLElementEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener<K extends keyof ChartElementEventMap>(
    type: K,
    listener: (this: ChartElement, event: ChartElementEventMap[K]) => void,
    options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener<K extends keyof HTMLElementEventMap>(
    type: K,
    listener: (this: ChartElement, event: HTMLElementEventMap[K]) => void,
    options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ): void;
}

declare global {
  interface HTMLElementTagNameMap {
    "m-chart": ChartElement;
  }
}

interface ParsedAttr {
  attr: string;
  option: string;
  kind: "string" | "boolean" | "number" | "numbers";
}

const toCamel = (name: string): string =>
  name.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());

const parseTypeAttributes = (types: readonly AnyChartType[]): ParsedAttr[] => {
  const seen = new Map<string, ParsedAttr>();
  for (const type of types) {
    if (!type.attributes) continue;
    for (const token of type.attributes.split(",")) {
      const trimmed = token.trim();
      if (!trimmed) continue;
      const [attr, tag] = trimmed.split(":");
      const kind: ParsedAttr["kind"] =
        tag === "?" ? "boolean" : tag === "#" ? "number" : tag === "[]" ? "numbers" : "string";
      if (!seen.has(attr)) {
        seen.set(attr, { attr, option: toCamel(attr), kind });
      }
    }
  }
  return [...seen.values()];
};

const parseNumbers = (raw: string | null): number[] =>
  raw ? raw.split(",").map((part) => Number(part.trim())).filter(Number.isFinite) : [];

interface ChartController {
  readonly element: HTMLElement;
  setType: (name: string) => void;
  getType: () => string;
  defaultOption: (key: string) => unknown;
  resetOption: (key: string) => void;
  update: (next: { data?: unknown; options?: Record<string, unknown> }) => ChartController;
  setData: (data: unknown) => ChartController;
  setOptions: (options: Record<string, unknown>) => ChartController;
  getData: () => unknown;
  getOptions: () => Record<string, unknown>;
  on: (event: string, handler: (detail: unknown) => void) => void;
  off: (event: string, handler: (detail: unknown) => void) => void;
  destroy: () => void;
}

const createController = (
  typeMap: Map<string, AnyChartType>,
  initialType: string,
  initialData: unknown,
  initialOptions: Record<string, unknown>,
): ChartController => {
  const placeholder = document.createElement("div");
  placeholder.className = "mtrl-chart";
  let currentTypeName = initialType;
  let currentData = initialData;
  let currentOptions: Record<string, unknown> = { ...initialOptions };
  let inner: ChartComponent<AnyChartType> | null = null;
  const listeners = new Map<string, Set<(detail: unknown) => void>>();

  const resolveType = (name: string): AnyChartType => {
    const found = typeMap.get(name);
    if (!found) {
      const available = [...typeMap.keys()].join(", ");
      throw new Error(
        `Unknown chart type "${name}". Pass it to defineChart({ types: [...] }) (registered: ${available}).`,
      );
    }
    return found;
  };

  const forward = (event: string) => (detail: unknown): void => {
    const set = listeners.get(event);
    if (!set) return;
    for (const handler of set) handler(detail);
  };

  const mount = (name: string): void => {
    const chartType = resolveType(name);
    const prev = inner ? inner.element : placeholder;
    const parent = prev.parentNode;
    const nextSibling = prev.nextSibling;
    if (inner) {
      inner.destroy();
      inner = null;
    }
    currentTypeName = name;
    inner = createChart({
      type: chartType,
      data: currentData as never,
      options: currentOptions as never,
    });
    for (const event of chartElementEventNames) {
      inner.on(event as never, forward(event) as never);
    }
    if (parent) {
      if (prev.parentNode === parent) prev.replaceWith(inner.element);
      else parent.insertBefore(inner.element, nextSibling);
    }
  };

  if (initialType) {
    mount(initialType);
  }

  const controller: ChartController = {
    get element() {
      return inner ? inner.element : placeholder;
    },
    setType(name: string) {
      if (!name) return;
      if (name === currentTypeName && inner) return;
      mount(name);
    },
    getType: () => currentTypeName,
    defaultOption(key: string) {
      const chartType = typeMap.get(currentTypeName);
      if (!chartType) return undefined;
      return (chartType.resolveOptions({}) as Record<string, unknown>)[key];
    },
    resetOption(key: string) {
      delete currentOptions[key];
      if (!inner) return;
      const def = controller.defaultOption(key);
      if (def !== undefined) {
        inner.setOptions({ [key]: def } as never);
      } else {
        inner.setOptions({ [key]: "" } as never);
        if ((inner.getOptions() as Record<string, unknown>)[key] !== undefined) {
          mount(currentTypeName);
        }
      }
    },
    update(next) {
      if (next.data !== undefined) currentData = next.data;
      if (next.options !== undefined) currentOptions = { ...currentOptions, ...next.options };
      inner?.update(next as never);
      return controller;
    },
    setData(data) {
      currentData = data;
      inner?.setData(data as never);
      return controller;
    },
    setOptions(options) {
      currentOptions = { ...currentOptions, ...options };
      inner?.setOptions(options as never);
      return controller;
    },
    getData: () => (inner ? inner.getData() : currentData),
    getOptions: () => (inner ? (inner.getOptions() as Record<string, unknown>) : currentOptions),
    on(event, handler) {
      let set = listeners.get(event);
      if (!set) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(handler);
    },
    off(event, handler) {
      listeners.get(event)?.delete(handler);
    },
    destroy() {
      inner?.destroy();
      inner = null;
      listeners.clear();
    },
  };
  return controller;
};

// Tracks registered tag -> sorted type names per CustomElementRegistry so a
// second defineChart with a different set of types on the same tag throws.
const registeredByRegistry = new WeakMap<CustomElementRegistry, Map<string, string>>();

const registryMap = (): Map<string, string> => {
  const reg = globalThis.customElements;
  let map = registeredByRegistry.get(reg);
  if (!map) {
    map = new Map();
    registeredByRegistry.set(reg, map);
  }
  return map;
};

export function defineChart(options: DefineChartOptions): string {
  const { types, ...defineOptions } = options ?? ({} as DefineChartOptions);
  if (!Array.isArray(types) || types.length === 0) {
    throw new TypeError("defineChart requires a non-empty `types` array (e.g. defineChart({ types: [chartBar] })).");
  }
  const prefix = defineOptions.prefix ?? "m";
  const tag = `${prefix}-chart`;
  const typeMap = new Map<string, AnyChartType>();
  for (const type of types) {
    if (!type || typeof type.name !== "string" || typeof type.feature !== "function") {
      throw new TypeError("defineChart received an invalid chart type.");
    }
    typeMap.set(type.name, type);
  }
  const signature = [...typeMap.keys()].sort().join(",");
  const registeredTags = registryMap();
  const existing = registeredTags.get(tag);
  if (existing !== undefined) {
    if (existing === signature) return tag;
    throw new Error(
      `<${tag}> is already defined with types [${existing}] and cannot be redefined with [${signature}]. Use a different prefix in defineChart({ types, prefix }) if you need a second tag.`,
    );
  }

  const extraAttrs = parseTypeAttributes(types);

  const attributes: Record<string, { type: "string" | "boolean" | "number"; update: (c: ChartController, value: unknown) => void }> = {
    type: {
      type: "string",
      update: (c, value) => {
        if (value !== null && value !== "") c.setType(String(value));
      },
    },
    title: {
      type: "string",
      update: (c, value) => (value === null ? c.resetOption("title") : c.setOptions({ title: String(value) })),
    },
    summary: {
      type: "string",
      update: (c, value) => (value === null ? c.resetOption("summary") : c.setOptions({ summary: String(value) })),
    },
    unit: {
      type: "string",
      update: (c, value) => (value === null ? c.resetOption("unit") : c.setOptions({ unit: String(value) })),
    },
    height: {
      type: "number",
      update: (c, value) => {
        if (typeof value === "number" && Number.isFinite(value)) c.setOptions({ height: value });
        else c.resetOption("height");
      },
    },
    "aria-label": {
      type: "string",
      update: (c, value) => (value === null ? c.resetOption("ariaLabel") : c.setOptions({ ariaLabel: String(value) })),
    },
    "no-legend": {
      type: "boolean",
      update: (c, value) => (Boolean(value) ? c.setOptions({ legend: false }) : c.resetOption("legend")),
    },
    "no-table": {
      type: "boolean",
      update: (c, value) => (Boolean(value) ? c.setOptions({ table: false }) : c.resetOption("table")),
    },
    value: {
      type: "number",
      update: (c, value) => {
        c.setData({ value: typeof value === "number" && Number.isFinite(value) ? value : null });
      },
    },
  };

  for (const entry of extraAttrs) {
    if (attributes[entry.attr]) continue;
    attributes[entry.attr] = {
      type: entry.kind === "numbers" ? "string" : entry.kind,
      update: (c, value) => {
        if (entry.kind === "boolean") {
          if (Boolean(value)) c.setOptions({ [entry.option]: true });
          else c.resetOption(entry.option);
        } else if (entry.kind === "number") {
          if (typeof value === "number" && Number.isFinite(value)) c.setOptions({ [entry.option]: value });
          else c.resetOption(entry.option);
        } else if (entry.kind === "numbers") {
          if (value === null) c.resetOption(entry.option);
          else c.setOptions({ [entry.option]: parseNumbers(String(value)) });
        } else {
          if (value === null) c.resetOption(entry.option);
          else c.setOptions({ [entry.option]: String(value) });
        }
      },
    };
  }

  const spec: ElementSpec<ChartController> = {
    name: "chart",
    ssr: false,
    styles: ["chart"],
    hostStyles: ":host{display:block}",
    create: (config: Record<string, unknown>) =>
      createController(
        typeMap,
        typeof config.type === "string" ? config.type : "",
        config.data,
        (config.options as Record<string, unknown> | undefined) ?? {},
      ),
    config: (host: HTMLElement) => {
      const opts: Record<string, unknown> = {};
      const str = (name: string, key: string): void => {
        const v = host.getAttribute(name);
        if (v) opts[key] = v;
      };
      str("title", "title");
      str("summary", "summary");
      str("unit", "unit");
      str("aria-label", "ariaLabel");
      const height = host.getAttribute("height");
      if (height) opts.height = Number(height);
      if (host.hasAttribute("no-legend")) opts.legend = false;
      if (host.hasAttribute("no-table")) opts.table = false;

      for (const entry of extraAttrs) {
        if (entry.kind === "boolean") {
          if (host.hasAttribute(entry.attr)) opts[entry.option] = true;
        } else if (entry.kind === "number") {
          const v = host.getAttribute(entry.attr);
          if (v !== null && v !== "") opts[entry.option] = Number(v);
        } else if (entry.kind === "numbers") {
          const v = host.getAttribute(entry.attr);
          if (v !== null) opts[entry.option] = parseNumbers(v);
        } else {
          str(entry.attr, entry.option);
        }
      }

      const rawValue = host.getAttribute("value");
      return {
        type: host.getAttribute("type") ?? "",
        data: rawValue !== null && rawValue !== "" ? { value: Number(rawValue) } : undefined,
        options: opts,
      };
    },
    attributes,
    properties: {
      type: {
        get: (c) => c.getType(),
        set: (c, value) => c.setType(String(value ?? "")),
        config: "type",
      },
      data: {
        get: (c) => c.getData(),
        set: (c, value) => c.setData(value),
        config: "data",
      },
      options: {
        get: (c) => c.getOptions(),
        set: (c, value) => c.setOptions((value as Record<string, unknown>) ?? {}),
        config: "options",
      },
    },
    methods: ["update", "setData", "setOptions", "getData", "getOptions"] as const,
    events: {
      pointfocus: { detail: (payload: unknown) => payload, state: true },
      pointactivate: { detail: (payload: unknown) => payload, state: true },
    },
  };

  const defined = defineElement<ChartController>(spec).define(defineOptions);
  registeredTags.set(tag, signature);
  return defined;
}
