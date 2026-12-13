// src/core/charts/contrast.ts
//
// Contrast measurement for series paint against the plot surface.
//
// The chart decisions ask for an essential mark to reach 3:1 against adjacent
// colours. Theme roles sometimes miss it — the tertiary role in a low-contrast
// theme, or any accent in forced colours — so the renderer applies an
// on-surface definition stroke or marker when the resolved pair falls short,
// keeping the series' dash, shape and hatch. The maths here is pure so tests
// can check it; resolving a colour needs a document.

/** A parsed sRGB colour. Alpha is kept as 0–1. */
export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const HEX = /^#([0-9a-f]{3,8})$/i;
const RGB = /^rgba?\(([^()]*)\)$/i;

const channel = (value: string): number | null => {
  const text = value.trim();
  if (text === "") return null;
  const number = text.endsWith("%") ? (Number(text.slice(0, -1)) / 100) * 255 : Number(text);
  return Number.isFinite(number) ? Math.min(255, Math.max(0, number)) : null;
};

/** Parses `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()` and `rgba()`. */
export function parseColor(input: string): Rgba | null {
  const text = String(input ?? "").trim();
  const hex = HEX.exec(text);
  if (hex) {
    const digits = hex[1];
    const expand = (at: number): number => parseInt(digits[at].repeat(2), 16);
    if (digits.length === 3 || digits.length === 4) {
      return {
        r: expand(0),
        g: expand(1),
        b: expand(2),
        a: digits.length === 4 ? expand(3) / 255 : 1,
      };
    }
    if (digits.length === 6 || digits.length === 8) {
      const pair = (at: number): number => parseInt(digits.slice(at, at + 2), 16);
      return {
        r: pair(0),
        g: pair(2),
        b: pair(4),
        a: digits.length === 8 ? pair(6) / 255 : 1,
      };
    }
    return null;
  }
  const rgb = RGB.exec(text);
  if (!rgb) return null;
  const parts = rgb[1].split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const [r, g, b] = parts.slice(0, 3).map(channel);
  if (r === null || g === null || b === null) return null;
  // Alpha is a 0–1 fraction (or a percentage), not a 0–255 channel.
  const alpha = parts.length > 3 ? parts[3].trim() : null;
  const fraction = alpha === null
    ? 1
    : alpha.endsWith("%")
      ? Number(alpha.slice(0, -1)) / 100
      : Number(alpha);
  return { r, g, b, a: Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 1 };
}

/** Flattens a translucent colour over an opaque backdrop. */
export function flatten(foreground: Rgba, backdrop: Rgba): Rgba {
  const a = foreground.a;
  return {
    r: foreground.r * a + backdrop.r * (1 - a),
    g: foreground.g * a + backdrop.g * (1 - a),
    b: foreground.b * a + backdrop.b * (1 - a),
    a: 1,
  };
}

/** WCAG relative luminance. */
export function relativeLuminance(color: Rgba): number {
  const linear = (value: number): number => {
    const s = value / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
}

/** WCAG contrast ratio, 1–21. */
export function contrastRatio(a: Rgba, b: Rgba): number {
  const left = relativeLuminance(a);
  const right = relativeLuminance(b);
  const [light, dark] = left >= right ? [left, right] : [right, left];
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Reads the resolved colour of a value inside a themed subtree.
 *
 * A `var()` reference only resolves where the theme's custom properties are
 * inherited, so the probe is appended to `root` rather than to `:root`. The
 * probe is removed before returning, so nothing is left in the DOM.
 */
export function resolveColorIn(root: Element, value: string): string {
  if (typeof document === "undefined" || typeof getComputedStyle === "undefined") return value;
  const probe = document.createElement("span");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = "position:absolute;width:0;height:0;visibility:hidden;pointer-events:none";
  probe.style.color = value;
  root.appendChild(probe);
  try {
    return getComputedStyle(probe).color || value;
  } finally {
    probe.remove();
  }
}

/** Whether a mark needs its on-surface definition stroke to reach the threshold. */
export function needsDefinitionStroke(
  fill: string,
  surface: string,
  threshold = 3,
): boolean {
  const mark = parseColor(fill);
  const below = parseColor(surface);
  if (!mark || !below) return false;
  return contrastRatio(flatten(mark, below), below) < threshold;
}

/** The paint a series mark actually shows: its fill, plus a definition stroke when needed. */
export interface GuardedPaint {
  id: string;
  /** The resolved fill, as a CSS colour. */
  fill: string;
  /** True when the mark carries the on-surface definition stroke. */
  definition: boolean;
}

/**
 * Resolves each series style in `root` and flags the ones whose fill does not
 * reach `threshold` against the surface. A flagged mark keeps its dash, shape
 * or hatch and adds a 1px on-surface stroke, so its boundary stays visible.
 */
export function guardSeriesPaints(
  root: Element,
  series: readonly { id: string; color: string }[],
  options: { surface: string; threshold?: number },
): GuardedPaint[] {
  const threshold = options.threshold ?? 3;
  return series.map((item) => {
    const fill = resolveColorIn(root, item.color);
    return {
      id: item.id,
      fill,
      definition: needsDefinitionStroke(fill, options.surface, threshold),
    };
  });
}
