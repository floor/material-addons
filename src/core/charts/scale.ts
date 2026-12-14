// src/core/charts/scale.ts
//
// Scales for the shared plot geometry: band scales for categories, linear
// scales for quantities, time scales for dates, and one angular/radial scale
// shared by pie, doughnut, gauge and radar. Domains are preserved through a
// resize; only the range changes, and tick density follows the plot size.

import type { TimeValue } from "./types";

export type { TimeValue } from "./types";

/** How many ticks fit in `extent` pixels at no less than `minSpacing` apart. */
export function tickCount(extent: number, minSpacing = 56, max = 12): number {
  if (!Number.isFinite(extent) || extent <= 0) return 2;
  return Math.max(2, Math.min(Math.max(2, Math.floor(max)), Math.floor(extent / Math.max(1, minSpacing)) + 1));
}

/** 1, 2, 5, 10 × the power of ten at or below `step`. */
export function niceStep(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 1;
  const exponent = Math.floor(Math.log10(step));
  const power = Math.pow(10, exponent);
  const fraction = step / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

// ---------------------------------------------------------------- band

export interface BandScale {
  /** The left edge of the band for `key`; undefined for an unknown key. */
  (key: string): number | undefined;
  readonly domain: readonly string[];
  readonly range: readonly [number, number];
  /** The full extent of one band, gap included. */
  readonly step: number;
  /** The drawn extent of one band. */
  readonly bandwidth: number;
  readonly ticks: () => string[];
}

export interface BandScaleOptions {
  /** Fraction of the step left as a gap between bands, 0–1. */
  paddingInner?: number;
  /** Fraction of the step left before the first and after the last band, 0–1. */
  paddingOuter?: number;
}

export function createBandScale(
  domain: readonly string[],
  range: readonly [number, number],
  options: BandScaleOptions = {},
): BandScale {
  const keys = [...domain];
  const [r0, r1] = range;
  const direction = r1 >= r0 ? 1 : -1;
  const paddingInner = Math.min(0.99, Math.max(0, options.paddingInner ?? 0.1));
  const paddingOuter = Math.min(1, Math.max(0, options.paddingOuter ?? 0));
  const count = keys.length;
  const span = Math.abs(r1 - r0);
  const step = count === 0 ? 0 : span / Math.max(1, count - paddingInner + paddingOuter * 2);
  const bandwidth = step * (1 - paddingInner);
  const start = r0 + direction * ((span - step * (count - paddingInner)) / 2 + paddingOuter * step);
  const index = new Map(keys.map((key, at) => [key, at]));
  const scale = ((key: string): number | undefined => {
    const at = index.get(key);
    return at === undefined ? undefined : start + direction * at * step;
  }) as BandScale;
  return Object.assign(scale, {
    domain: keys,
    range: [r0, r1] as const,
    step,
    bandwidth,
    ticks: () => [...keys],
  });
}

// -------------------------------------------------------------- linear

export interface LinearScale {
  (value: number): number;
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
  ticks: (count?: number) => number[];
  invert: (pixel: number) => number;
}

export interface LinearScaleOptions {
  /** Round the domain out to a nice tick boundary. */
  nice?: boolean;
  /** Keep results inside the range. */
  clamp?: boolean;
  /** Extend the domain to include zero, as a bar value domain must. */
  includeZero?: boolean;
}

export function createLinearScale(
  domain: readonly [number, number],
  range: readonly [number, number],
  options: LinearScaleOptions = {},
): LinearScale {
  let [d0, d1] = domain;
  if (!Number.isFinite(d0) || !Number.isFinite(d1)) [d0, d1] = [0, 1];
  if (options.includeZero) {
    d0 = Math.min(d0, 0);
    d1 = Math.max(d1, 0);
  }
  if (d0 === d1) {
    const pad = d0 === 0 ? 1 : Math.abs(d0) * 0.5;
    d0 -= pad;
    d1 += pad;
  }
  const [r0, r1] = range;
  const project = (value: number): number => {
    const t = (value - d0) / (d1 - d0);
    const pixel = r0 + t * (r1 - r0);
    return options.clamp ? Math.min(Math.max(pixel, Math.min(r0, r1)), Math.max(r0, r1)) : pixel;
  };
  if (options.nice) {
    const step = niceStep(Math.abs(d1 - d0) / 4);
    d0 = Math.floor(d0 / step) * step;
    d1 = Math.ceil(d1 / step) * step;
  }
  const scale = project as LinearScale;
  return Object.assign(scale, {
    domain: [d0, d1] as const,
    range: [r0, r1] as const,
    ticks(count = 5): number[] {
      const wanted = Math.max(2, Math.floor(count));
      const step = niceStep(Math.abs(d1 - d0) / (wanted - 1));
      const first = Math.ceil(d0 / step - 1e-9) * step;
      const values: number[] = [];
      for (let value = first; value <= d1 + step * 1e-9; value += step) {
        // Round away floating drift such as 0.30000000000000004.
        values.push(Number(value.toFixed(Math.max(0, -Math.floor(Math.log10(step)) + 3))));
      }
      return values;
    },
    invert(pixel: number): number {
      const t = r1 === r0 ? 0 : (pixel - r0) / (r1 - r0);
      return d0 + t * (d1 - d0);
    },
  });
}

// ---------------------------------------------------------------- time

export interface TimeScale {
  (value: TimeValue): number;
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
  ticks: (count?: number) => Date[];
  invert: (pixel: number) => Date;
  /** The label formatter attached to this scale, as a renderer reads it. */
  readonly format: (value: Date) => string;
}

const TIME_STEPS: { ms: number; unit: "second" | "minute" | "hour" | "day" | "month" | "year" }[] = [
  { ms: 1_000, unit: "second" },
  { ms: 5_000, unit: "second" },
  { ms: 15_000, unit: "second" },
  { ms: 30_000, unit: "second" },
  { ms: 60_000, unit: "minute" },
  { ms: 5 * 60_000, unit: "minute" },
  { ms: 15 * 60_000, unit: "minute" },
  { ms: 30 * 60_000, unit: "minute" },
  { ms: 3_600_000, unit: "hour" },
  { ms: 6 * 3_600_000, unit: "hour" },
  { ms: 12 * 3_600_000, unit: "hour" },
  { ms: 86_400_000, unit: "day" },
  { ms: 2 * 86_400_000, unit: "day" },
  { ms: 7 * 86_400_000, unit: "day" },
  { ms: 30 * 86_400_000, unit: "month" },
  { ms: 91 * 86_400_000, unit: "month" },
  { ms: 365 * 86_400_000, unit: "year" },
];

export interface TimeScaleOptions {
  clamp?: boolean;
  format?: (value: Date) => string;
}

export function createTimeScale(
  domain: readonly [TimeValue, TimeValue],
  range: readonly [number, number],
  options: TimeScaleOptions = {},
): TimeScale {
  const linear = createLinearScale(
    [new Date(domain[0]).getTime(), new Date(domain[1]).getTime()],
    range,
    { clamp: options.clamp },
  );
  const step = (wanted: number): (typeof TIME_STEPS)[number] => {
    const target = Math.abs(linear.domain[1] - linear.domain[0]) / Math.max(1, wanted - 1);
    return TIME_STEPS.find((candidate) => candidate.ms >= target) ?? TIME_STEPS[TIME_STEPS.length - 1];
  };
  const format = options.format ?? ((value: Date) => value.toLocaleDateString());
  const scale = ((value: TimeValue): number => linear(new Date(value).getTime())) as TimeScale;
  return Object.assign(scale, {
    domain: linear.domain,
    range: linear.range,
    ticks(count = 5): Date[] {
      const chosen = step(Math.max(2, Math.floor(count)));
      const width = chosen.ms;
      const first = Math.ceil(linear.domain[0] / width) * width;
      const values: Date[] = [];
      for (let value = first; value <= linear.domain[1]; value += width) values.push(new Date(value));
      return values;
    },
    invert: (pixel: number): Date => new Date(linear.invert(pixel)),
    format,
  });
}

// -------------------------------------------------------------- radial

export interface RadialScale {
  /** Angle in radians for a value in the angular domain. */
  angle: (value: number) => number;
  /** Radius in pixels for a fraction 0–1 of the radial band. */
  radius: (fraction: number) => number;
  /** Cartesian point for an angle and radius, measured from the centre. */
  point: (angle: number, radius: number) => [number, number];
  /** The path data for an annulus sector. */
  arc: (start: number, end: number, inner: number, outer: number) => string;
  readonly center: readonly [number, number];
  readonly innerRadius: number;
  readonly outerRadius: number;
}

export interface RadialScaleOptions {
  width: number;
  height: number;
  innerRadius?: number;
  outerRadius?: number;
  /** Domain of the angular values; defaults to [0, 1]. */
  domain?: readonly [number, number];
  /** Radians, default −π/2 (twelve o'clock). */
  startAngle?: number;
  /** Radians, default startAngle + 2π. */
  endAngle?: number;
}

const TAU = Math.PI * 2;

export function createRadialScale(options: RadialScaleOptions): RadialScale {
  const width = Math.max(0, options.width);
  const height = Math.max(0, options.height);
  const outerRadius = options.outerRadius ?? Math.max(0, Math.min(width, height) / 2);
  const innerRadius = Math.min(outerRadius, Math.max(0, options.innerRadius ?? 0));
  const [d0, d1] = options.domain ?? [0, 1];
  const startAngle = options.startAngle ?? -Math.PI / 2;
  const endAngle = options.endAngle ?? startAngle + TAU;
  const center: [number, number] = [width / 2, height / 2];
  const angle = (value: number): number => {
    const t = d1 === d0 ? 0 : (value - d0) / (d1 - d0);
    return startAngle + t * (endAngle - startAngle);
  };
  const radius = (fraction: number): number => innerRadius + (outerRadius - innerRadius) * Math.min(1, Math.max(0, fraction));
  const point = (at: number, atRadius: number): [number, number] => [
    center[0] + Math.cos(at) * atRadius,
    center[1] + Math.sin(at) * atRadius,
  ];
  const arc = (start: number, end: number, inner: number, outer: number): string => {
    const sweep = end - start;
    if (outer <= 0 || sweep <= 0) return "";
    const [ox0, oy0] = point(start, outer);
    const [ox1, oy1] = point(end, outer);
    // A full sweep closes on its own start point; one arc command there is
    // degenerate and some renderers omit it. Two semicircles keep the circle
    // visible, and the annulus draws its inner ring in the opposite direction
    // so the nonzero fill rule keeps the hole.
    if (sweep >= TAU - 1e-6) {
      const [oxm, oym] = point(start + Math.PI, outer);
      if (inner <= 0) {
        return `M ${center[0]} ${center[1]} L ${ox0} ${oy0}`
          + ` A ${outer} ${outer} 0 0 1 ${oxm} ${oym}`
          + ` A ${outer} ${outer} 0 0 1 ${ox0} ${oy0} Z`;
      }
      const [ix0, iy0] = point(start, inner);
      const [ixm, iym] = point(start + Math.PI, inner);
      return `M ${ox0} ${oy0}`
        + ` A ${outer} ${outer} 0 0 1 ${oxm} ${oym}`
        + ` A ${outer} ${outer} 0 0 1 ${ox0} ${oy0} Z`
        + ` M ${ix0} ${iy0}`
        + ` A ${inner} ${inner} 0 0 0 ${ixm} ${iym}`
        + ` A ${inner} ${inner} 0 0 0 ${ix0} ${iy0} Z`;
    }
    const large = sweep > Math.PI ? 1 : 0;
    if (inner <= 0) {
      return `M ${center[0]} ${center[1]} L ${ox0} ${oy0} A ${outer} ${outer} 0 ${large} 1 ${ox1} ${oy1} Z`;
    }
    const [ix1, iy1] = point(end, inner);
    const [ix0, iy0] = point(start, inner);
    return [
      `M ${ox0} ${oy0}`,
      `A ${outer} ${outer} 0 ${large} 1 ${ox1} ${oy1}`,
      `L ${ix1} ${iy1}`,
      `A ${inner} ${inner} 0 ${large} 0 ${ix0} ${iy0}`,
      "Z",
    ].join(" ");
  };
  return { angle, radius, point, arc, center, innerRadius, outerRadius };
}
