import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createAccordion } from "../components/accordion";
import type {
  AccordionComponent,
  AccordionConfig,
  AccordionColumn,
  AccordionRowConfig,
  AccordionSortDetail,
  AccordionToggleDetail,
} from "../components/accordion";

type SortOption = false | "auto" | { key: string; direction?: "ascending" | "descending" };

const rowsByHost = new WeakMap<HTMLElement, readonly AccordionRowConfig[]>();
const rowsByComponent = new WeakMap<AccordionComponent, readonly AccordionRowConfig[]>();
const columnsByHost = new WeakMap<HTMLElement, readonly AccordionColumn[]>();
const columnsByComponent = new WeakMap<AccordionComponent, readonly AccordionColumn[]>();
const totalByHost = new WeakMap<HTMLElement, false | Record<string, unknown>>();
const totalByComponent = new WeakMap<AccordionComponent, false | Record<string, unknown>>();
const sortByHost = new WeakMap<HTMLElement, SortOption>();
const sortByComponent = new WeakMap<AccordionComponent, SortOption>();

const hostOf = (component: AccordionComponent): HTMLElement | null => {
  const root = component.element.getRootNode();
  return root instanceof ShadowRoot ? (root.host as HTMLElement) : null;
};

const rowsValue = (value: unknown): readonly AccordionRowConfig[] =>
  Array.isArray(value) ? [...(value as AccordionRowConfig[])] : [];

const spec = {
  name: "accordion-list",
  ssr: false,
  create: (config: Record<string, unknown>) => {
    const rows = rowsValue(config.rows);
    const columns = Array.isArray(config.columns) ? [...(config.columns as AccordionColumn[])] : [];
    const total = config.total && typeof config.total === "object" ? config.total as Record<string, unknown> : false;
    const sort = (config.sort ?? false) as SortOption;
    const component = createAccordion({ ...(config as AccordionConfig), rows, columns, total, sort });
    rowsByComponent.set(component, rows);
    columnsByComponent.set(component, columns);
    totalByComponent.set(component, total);
    sortByComponent.set(component, sort);
    return component;
  },
  styles: ["accordion"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => {
    const config: Record<string, unknown> = {};
    if (rowsByHost.has(host)) config.rows = rowsByHost.get(host);
    if (columnsByHost.has(host)) config.columns = columnsByHost.get(host);
    if (totalByHost.has(host)) config.total = totalByHost.get(host);
    if (sortByHost.has(host)) config.sort = sortByHost.get(host);
    return config;
  },
  setup: (host: HTMLElement, component: AccordionComponent) => {
    rowsByHost.set(host, rowsByComponent.get(component) ?? []);
    columnsByHost.set(host, columnsByComponent.get(component) ?? []);
    totalByHost.set(host, totalByComponent.get(component) ?? false);
    if (sortByHost.has(host)) sortByHost.set(host, sortByComponent.get(component) ?? false);
  },
  attributes: {
    layout: { type: "string", config: "layout" },
    multiple: { type: "boolean", config: "multiple" },
    density: { type: "number", config: "density" },
    variant: { type: "string", config: "variant" },
    dividers: { type: "string", config: "dividers" },
    chevron: { type: "string", config: "chevron" },
    motion: { type: "boolean-value", config: "motion" },
    expandable: { type: "string", config: "expandable" },
    sort: {
      type: "string",
      config: "sort",
      update: (component: AccordionComponent, value: unknown) => {
        const sort = (value === "auto" ? "auto" : false) as SortOption;
        sortByComponent.set(component, sort);
        const host = hostOf(component);
        if (host) sortByHost.set(host, sort);
        component.setSort(sort);
      },
    },
  },
  properties: {
    rows: {
      config: "rows",
      get: (component: AccordionComponent) => rowsByComponent.get(component) ?? [],
      set: (component: AccordionComponent, value: unknown) => {
        const rows = rowsValue(value);
        rowsByComponent.set(component, rows);
        const host = hostOf(component);
        if (host) rowsByHost.set(host, rows);
        component.setRows(rows);
      },
    },
    columns: {
      config: "columns",
      get: (component: AccordionComponent) => columnsByComponent.get(component) ?? [],
      set: (component: AccordionComponent, value: unknown) => {
        const columns = Array.isArray(value) ? [...(value as AccordionColumn[])] : [];
        columnsByComponent.set(component, columns);
        const host = hostOf(component);
        if (host) columnsByHost.set(host, columns);
        component.setColumns(columns);
      },
    },
    total: {
      config: "total",
      get: (component: AccordionComponent) => totalByComponent.get(component) ?? false,
      set: (component: AccordionComponent, value: unknown) => {
        const total = value && typeof value === "object" ? value as Record<string, unknown> : false;
        totalByComponent.set(component, total);
        const host = hostOf(component);
        if (host) totalByHost.set(host, total);
        component.setTotal(total);
      },
    },
    sort: {
      config: "sort",
      get: (component: AccordionComponent) => sortByComponent.get(component) ?? false,
      set: (component: AccordionComponent, value: unknown) => {
        const sort = (value ?? false) as SortOption;
        sortByComponent.set(component, sort);
        const host = hostOf(component);
        if (host) sortByHost.set(host, sort);
        component.setSort(sort);
      },
    },
  },
  methods: [
    "open",
    "close",
    "toggle",
    "openAll",
    "closeAll",
    "isOpen",
    "getExpanded",
    "setExpanded",
    "updateRow",
    "setRows",
    "setColumns",
    "setTotal",
    "setSort",
    "destroy",
  ] as const,
  events: {
    open: {},
    close: {},
    toggle: {},
    sort: {},
  },
} satisfies ElementSpec<AccordionComponent>;

export type AccordionListSpec = typeof spec;
export type AccordionListElementEventMap = {
  open: CustomEvent<AccordionToggleDetail>;
  close: CustomEvent<AccordionToggleDetail>;
  toggle: CustomEvent<AccordionToggleDetail>;
  sort: CustomEvent<AccordionSortDetail>;
};
export const accordionListElementEventNames = Object.keys(spec.events) as (keyof AccordionListElementEventMap)[];

export interface AccordionListElement extends ElementInstance<AccordionListSpec, AccordionComponent> {
  rows: readonly AccordionRowConfig[];
  columns: readonly AccordionColumn[];
  total: false | Record<string, unknown>;
  sort: SortOption;
}

declare global {
  interface HTMLElementTagNameMap { "m-accordion-list": AccordionListElement }
}

export const accordionListElement = defineElement<AccordionComponent>(spec);

export function defineAccordionList(options: DefineOptions = {}): string {
  return accordionListElement.define(options);
}
