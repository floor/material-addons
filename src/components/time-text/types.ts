// src/components/time-text/types.ts

import type { BaseConfig } from "material/core/compose";

/** The hour cycles Intl.DateTimeFormat accepts. */
export type TimeTextHourCycle = "h11" | "h12" | "h23" | "h24";

export interface TimeTextOptions {
  /** BCP 47 language tag or fallback list. `null` resets to the runtime locale. */
  locale?: string | readonly string[] | null;
  /** IANA time zone. `null` resets to the runtime time zone. */
  timeZone?: string | null;
  /** Preferred hour cycle. `null` resets to the locale's default. */
  hourCycle?: TimeTextHourCycle | null;
}

export interface TimeTextConfig extends BaseConfig {
  options?: TimeTextOptions;
  /** Extra classes on the time element. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
}

export interface TimeTextComponent {
  /** The semantic inline `<time>` element carrying `datetime`. */
  element: HTMLTimeElement;
  /** Patches options, reformats the current time and realigns the minute timer. */
  update: (next: { options?: TimeTextOptions }) => TimeTextComponent;
  setOptions: (options: TimeTextOptions) => TimeTextComponent;
  /** A shallow snapshot of the resolved options. */
  getOptions: () => TimeTextOptions;
  destroy: () => void;
}
