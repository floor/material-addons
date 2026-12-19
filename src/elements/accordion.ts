import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createAccordion } from "../components/accordion";
import type {
  AccordionComponent,
  AccordionConfig,
  AccordionRowConfig,
  AccordionToggleDetail,
} from "../components/accordion";

const rowsByHost = new WeakMap<HTMLElement, readonly AccordionRowConfig[]>();
const rowsByComponent = new WeakMap<AccordionComponent, readonly AccordionRowConfig[]>();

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
    const component = createAccordion({ ...(config as AccordionConfig), rows });
    rowsByComponent.set(component, rows);
    return component;
  },
  styles: ["accordion"],
  hostStyles: ":host{display:block}",
  config: (host: HTMLElement) => ({ rows: rowsByHost.get(host) ?? [] }),
  setup: (host: HTMLElement, component: AccordionComponent) => {
    rowsByHost.set(host, rowsByComponent.get(component) ?? []);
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
    "destroy",
  ] as const,
  events: {
    open: {},
    close: {},
    toggle: {},
  },
} satisfies ElementSpec<AccordionComponent>;

export type AccordionListSpec = typeof spec;
export type AccordionListElementEventMap = {
  open: CustomEvent<AccordionToggleDetail>;
  close: CustomEvent<AccordionToggleDetail>;
  toggle: CustomEvent<AccordionToggleDetail>;
};
export const accordionListElementEventNames = Object.keys(spec.events) as (keyof AccordionListElementEventMap)[];

export interface AccordionListElement extends ElementInstance<AccordionListSpec, AccordionComponent> {
  rows: readonly AccordionRowConfig[];
}

declare global {
  interface HTMLElementTagNameMap { "m-accordion-list": AccordionListElement }
}

export const accordionListElement = defineElement<AccordionComponent>(spec);

export function defineAccordionList(options: DefineOptions = {}): string {
  return accordionListElement.define(options);
}
