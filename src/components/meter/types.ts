// src/components/meter/types.ts

import type { BaseConfig } from "material/core/compose";

/** The meter's reading; null or a non-finite input shows no reading. */
export interface MeterData {
  value: number | null;
}

export interface MeterOptions {
  /** The lower bound of the range. @default 0 */
  min?: number;
  /** The upper bound of the range; must be greater than `min`. @default 100 */
  max?: number;
  /** The low end of the range, drawn as a band by the native meter. */
  low?: number;
  /** The high end of the range, drawn as a band by the native meter. */
  high?: number;
  /** The optimal value, drawn as a band by the native meter. */
  optimum?: number;
  /** Unit appended to the value, the range and the bands when no `formatValue` is set. */
  unit?: string;
  /** Formats the value, the bounds and the bands; the formatter owns any unit text. */
  formatValue?: (value: number) => string;
  /** Visible title, set in title-small. */
  title?: string;
  /** Concise visible summary of what the reading is. */
  summary?: string;
  /** Accessible name for the meter. @default "Meter" */
  ariaLabel?: string;
}

export interface MeterConfig extends BaseConfig {
  data?: MeterData;
  options?: MeterOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
}

export interface MeterComponent {
  element: HTMLElement;
  /** Replaces the reading and patches supplied options. Emits no interaction events. */
  update: (next: { data?: MeterData; options?: MeterOptions }) => MeterComponent;
  setData: (data: MeterData) => MeterComponent;
  setOptions: (options: MeterOptions) => MeterComponent;
  getData: () => MeterData;
  getOptions: () => MeterOptions;
  destroy: () => void;
}
