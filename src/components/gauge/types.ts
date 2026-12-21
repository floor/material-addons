// src/components/gauge/types.ts

import type { BaseConfig } from "material/core/compose";

/** The gauge's reading; null or a non-finite input shows no reading. */
export interface GaugeData {
  value: number | null;
}

export interface GaugeOptions {
  /** The lower bound of the scale. @default 0 */
  min?: number;
  /** The upper bound of the scale; must be greater than `min`. @default 100 */
  max?: number;
  /** Unit appended to the value, the range and the thresholds when no `formatValue` is set. */
  unit?: string;
  /** Formats the value, the bounds and the thresholds; the formatter owns any unit text. */
  formatValue?: (value: number) => string;
  /** Visible title, set in title-small. */
  title?: string;
  /** Concise visible summary of what the reading is. */
  summary?: string;
  /** Accessible name for the figure. @default "Gauge" */
  ariaLabel?: string;
  /** Values inside the bounds to mark on the track, printed with the reading. */
  thresholds?: readonly number[];
  /** Plot height in pixels; the width follows the container. @default 200 */
  height?: number;
}

export interface GaugeConfig extends BaseConfig {
  data?: GaugeData;
  options?: GaugeOptions;
  /** Extra classes on the root. A string or a list of class names. */
  class?: string | string[];
  /** Alias of `class`. */
  className?: string | string[];
}

export interface GaugeComponent {
  element: HTMLElement;
  /** Replaces supplied data and patches supplied options. Emits no interaction events. */
  update: (next: { data?: GaugeData; options?: GaugeOptions }) => GaugeComponent;
  setData: (data: GaugeData) => GaugeComponent;
  setOptions: (options: GaugeOptions) => GaugeComponent;
  getData: () => GaugeData;
  getOptions: () => GaugeOptions;
  destroy: () => void;
}
