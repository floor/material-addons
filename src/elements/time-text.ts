import { defineElement, type DefineOptions, type ElementInstance, type ElementSpec } from "material/elements";
import { createTimeText } from "../components/time-text";
import type {
  TimeTextComponent,
  TimeTextConfig,
  TimeTextHourCycle,
  TimeTextOptions,
} from "../components/time-text/types";

const hourCycles = new Set(["h11", "h12", "h23", "h24"]);

const hourCycleOf = (value: unknown): TimeTextHourCycle | null => {
  if (value === null) return null;
  const string = String(value);
  return hourCycles.has(string) ? (string as TimeTextHourCycle) : null;
};

const spec = {
  name: "time-text",
  ssr: false,
  create: (config: Record<string, unknown>) => createTimeText(config as TimeTextConfig),
  styles: ["time-text"],
  hostStyles: ":host{display:inline}",
  config: (host: HTMLElement) => {
    const options: TimeTextOptions = {};
    const locale = host.getAttribute("locale");
    if (locale) options.locale = locale;
    const timeZone = host.getAttribute("time-zone");
    if (timeZone) options.timeZone = timeZone;
    const hourCycle = host.getAttribute("hour-cycle");
    if (hourCycle && hourCycles.has(hourCycle)) options.hourCycle = hourCycle as TimeTextHourCycle;
    return { options };
  },
  attributes: {
    locale: {
      type: "string",
      update: (c: TimeTextComponent, value: unknown) =>
        c.setOptions({ locale: value === null ? null : String(value) }),
    },
    "time-zone": {
      type: "string",
      update: (c: TimeTextComponent, value: unknown) =>
        c.setOptions({ timeZone: value === null ? null : String(value) }),
    },
    "hour-cycle": {
      type: "string",
      update: (c: TimeTextComponent, value: unknown) => c.setOptions({ hourCycle: hourCycleOf(value) }),
    },
  },
  properties: {
    options: {
      get: (c: TimeTextComponent) => c.getOptions(),
      set: (c: TimeTextComponent, value: unknown) => c.setOptions((value ?? {}) as TimeTextOptions),
      config: "options",
    },
  },
  methods: ["update", "setOptions", "getOptions"] as const,
  events: {},
} satisfies ElementSpec<TimeTextComponent>;

export type TimeTextSpec = typeof spec;
export type TimeTextElementEventMap = Record<never, never>;
export const timeTextElementEventNames = [] as const;

export interface TimeTextElement extends ElementInstance<TimeTextSpec, TimeTextComponent> {
  options: TimeTextOptions;
}

declare global {
  interface HTMLElementTagNameMap { "m-time-text": TimeTextElement }
}

export const timeTextElement = defineElement<TimeTextComponent>(spec);

export function defineTimeText(options: DefineOptions = {}): string {
  return timeTextElement.define(options);
}
