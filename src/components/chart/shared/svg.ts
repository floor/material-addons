// src/core/charts/svg.ts
//
// Inline SVG for the plot. Marks are addressable elements with CSS styling and
// hit targets; geometry, scales and scheduling are shared by every renderer.
// The plot observes its container and recomputes its range, label placement
// and tick density from the content size, preserving the data domain.

export const SVG_NS = "http://www.w3.org/2000/svg";

// One monotonic counter for every generated id. SVG `url(#id)` resolves in
// document order, so a plot, a legend sample and a second chart on the same
// page must never share an id.
let generated = 0;

/** A document-unique id for a generated `<svg>`, `<pattern>` or `<defs>` owner. */
export function nextChartId(prefix = "mtrl-chart"): string {
  return `${prefix}-${(++generated).toString(36)}`;
}

type Attrs = Record<string, string | number | boolean | null | undefined>;

/** Attaches a creator to an element's own document, so an iframe works too. */
const ownerDocument = (node?: Node | null): Document =>
  (node?.ownerDocument ?? globalThis.document) as Document;

/** Creates an SVG element from a tag name and attributes. */
export function createSvg<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Attrs = {},
  parent?: Node | null,
): SVGElementTagNameMap[K] {
  const element = ownerDocument(parent).createElementNS(SVG_NS, name) as SVGElementTagNameMap[K];
  setAttributes(element, attrs);
  if (parent) parent.appendChild(element);
  return element;
}

/** Sets attributes, skipping null, undefined and false. */
export function setAttributes(element: Element, attrs: Attrs): void {
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    element.setAttribute(name, value === true ? "" : String(value));
  }
}

/** The size of an element's content box, rounded to whole pixels. */
export function measure(element: Element): { width: number; height: number } {
  const box = element as HTMLElement;
  const width = Math.max(0, Math.round(box.clientWidth || box.getBoundingClientRect().width || 0));
  const height = Math.max(0, Math.round(box.clientHeight || box.getBoundingClientRect().height || 0));
  return { width, height };
}

/**
 * Observes an element's size and calls `callback` on change.
 *
 * Prefers ResizeObserver; when it is absent (server rendering, a minimal DOM)
 * it falls back to the window resize event, and a caller may drive the same
 * callback by hand.
 */
export function observeSize(
  element: HTMLElement,
  callback: (size: { width: number; height: number }) => void,
): () => void {
  let active = true;
  let frame = 0;
  const emit = (): void => {
    if (!active) return;
    const size = measure(element);
    callback(size);
  };
  const schedule = (): void => {
    if (!active) return;
    if (typeof requestAnimationFrame === "function") {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(emit);
    } else {
      emit();
    }
  };
  const ResizeObserverCtor = (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver
    ?? (element.ownerDocument?.defaultView as { ResizeObserver?: typeof ResizeObserver } | null)?.ResizeObserver;
  let observer: ResizeObserver | undefined;
  if (typeof ResizeObserverCtor === "function") {
    observer = new ResizeObserverCtor(schedule);
    observer.observe(element);
  } else {
    const view = element.ownerDocument?.defaultView;
    view?.addEventListener("resize", schedule);
  }
  return () => {
    active = false;
    if (frame && typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
    observer?.disconnect();
    element.ownerDocument?.defaultView?.removeEventListener("resize", schedule);
  };
}

export interface PlotMargin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PlotSurface {
  /** The SVG element; hidden from assistive technology when a table is present. */
  readonly svg: SVGSVGElement;
  /** The layer marks are drawn in, already translated to the plot origin. */
  readonly plot: SVGGElement;
  readonly width: number;
  readonly height: number;
  readonly plotWidth: number;
  readonly plotHeight: number;
  readonly margin: PlotMargin;
  /** Sets the content size; the viewBox follows it. */
  setSize: (width: number, height: number) => void;
  /** Recomputes and calls back whenever the host's size changes. */
  observe: (callback: (size: { width: number; height: number }) => void) => () => void;
  destroy: () => void;
}

export interface PlotSurfaceOptions {
  margin?: Partial<PlotMargin>;
  /** The accessible name used when the plot is exposed as an image. */
  label?: string;
  /**
   * True when another element carries the data (the native table). The SVG
   * then stays out of the accessibility tree and only its text nodes remain
   * addressable. Default true.
   */
  decorative?: boolean;
}

/** Creates the SVG plot surface inside a host element. */
export function createPlotSurface(host: HTMLElement, options: PlotSurfaceOptions = {}): PlotSurface {
  const margin: PlotMargin = {
    top: 8, right: 8, bottom: 8, left: 8, ...options.margin,
  };
  const id = nextChartId();
  const svg = createSvg("svg", {
    class: "mtrl-chart__plot",
    id,
    role: options.decorative === false ? "img" : undefined,
    "aria-label": options.decorative === false ? options.label : undefined,
    "aria-hidden": options.decorative === false ? undefined : "true",
    focusable: "false",
  }, host);
  svg.style.display = "block";
  const plot = createSvg("g", { class: "mtrl-chart__marks" }, svg);
  let width = 0;
  let height = 0;
  const surface: PlotSurface = {
    svg,
    plot,
    get width() {
      return width;
    },
    get height() {
      return height;
    },
    get plotWidth() {
      return Math.max(0, width - margin.left - margin.right);
    },
    get plotHeight() {
      return Math.max(0, height - margin.top - margin.bottom);
    },
    margin,
    setSize(nextWidth: number, nextHeight: number) {
      width = Math.max(0, Math.round(nextWidth));
      height = Math.max(0, Math.round(nextHeight));
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
      svg.setAttribute("width", String(width));
      svg.setAttribute("height", String(height));
      plot.setAttribute("transform", `translate(${margin.left} ${margin.top})`);
    },
    observe(callback) {
      return observeSize(host, callback);
    },
    destroy() {
      svg.remove();
    },
  };
  return surface;
}

/** Creates a `<marker>`-free shape element for a scatter/legend marker. */
export function createMarker(
  shape: "circle" | "square" | "triangle" | "diamond",
  attrs: Attrs,
  parent?: Node | null,
): SVGElement {
  const size = Number(attrs.size ?? 8) || 8;
  const common: Attrs = { ...attrs };
  delete common.size;
  if (shape === "circle") {
    return createSvg("circle", { r: size / 2, ...common }, parent);
  }
  const half = size / 2;
  const paths: Record<string, string> = {
    square: `M ${-half} ${-half} H ${half} V ${half} H ${-half} Z`,
    triangle: `M 0 ${-half} L ${half} ${half} L ${-half} ${half} Z`,
    diamond: `M 0 ${-half} L ${half} 0 L 0 ${half} L ${-half} 0 Z`,
  };
  const transform = common.transform ? `${common.transform} ` : "";
  delete common.transform;
  return createSvg("path", { d: paths[shape], transform: `${transform}translate(${attrs.cx ?? 0} ${attrs.cy ?? 0})`, ...common }, parent);
}

/**
 * Draws the hatch `<defs>` for the given styles and returns a map from style
 * id to the `url(#…)` paint a filled mark uses. The first cycle returns
 * `null`, meaning a flat fill; later cycles repeat the role colour with a
 * distinguishable hatch.
 */
export function createHatches(
  svg: SVGSVGElement,
  styles: readonly { id: string; hatch: string; color: string }[],
): Map<string, string | null> {
  const defs = createSvg("defs", {}, svg);
  const paints = new Map<string, string | null>();
  for (const style of styles) {
    if (style.hatch === "none") {
      paints.set(style.id, null);
      continue;
    }
    const patternId = nextChartId("mtrl-chart-hatch");
    const pattern = createSvg("pattern", {
      id: patternId,
      patternUnits: "userSpaceOnUse",
      width: 8,
      height: 8,
      "data-hatch": style.hatch,
    }, defs);
    createSvg("rect", { width: 8, height: 8, fill: style.color, "fill-opacity": 0.18 }, pattern);
    const line = (x1: number, y1: number, x2: number, y2: number): void => {
      createSvg("line", {
        x1, y1, x2, y2, stroke: style.color, "stroke-width": 1, "stroke-linecap": "square",
      }, pattern);
    };
    if (style.hatch === "diagonal") {
      line(-2, 6, 6, -2);
      line(2, 10, 10, 2);
    } else if (style.hatch === "cross") {
      line(-2, 6, 6, -2);
      line(2, 10, 10, 2);
      line(-2, 2, 6, 10);
      line(2, -2, 10, 6);
    } else if (style.hatch === "dots") {
      createSvg("circle", { cx: 2, cy: 2, r: 1.2, fill: style.color }, pattern);
      createSvg("circle", { cx: 6, cy: 6, r: 1.2, fill: style.color }, pattern);
    }
    paints.set(style.id, `url(#${patternId})`);
  }
  return paints;
}
