// src/core/charts/navigate.ts
//
// The point explorer: one tab stop into the plot, arrow keys through points in
// logical data order and between series, Home and End for the ends, and Tab to
// leave. Focus, hover and touch all produce the same visible focus marker and
// the same value detail, and Escape dismisses the tooltip. The explorer keeps
// the active point by id across updates, so a programmatic redraw preserves
// focus, and it announces only real moves — never routine hover or resize.

import { createLiveStatus, describePoint, type LiveStatus } from "./a11y";
import type { PointDetail } from "./types";

export interface ExplorerPoint {
  id: string;
  seriesId?: string;
  seriesLabel?: string;
  /** The category or axis label shown in the announcement and tooltip. */
  label?: string;
  value: number | null;
  unit?: string;
  /** The mark's centre within the plot, for the focus marker. */
  x?: number;
  y?: number;
  /** Marker shape, when the renderer wants the focus ring to follow it. */
  radius?: number;
}

export interface PointExplorerOptions {
  /** The element that holds the single tab stop. */
  root: HTMLElement;
  points: readonly ExplorerPoint[];
  /** The focus marker drawn on the active point. */
  marker?: SVGElement | null;
  status?: LiveStatus | null;
  tooltip?: HTMLElement | null;
  /** Called on every real move, with the input source. */
  onChange?: (detail: PointDetail) => void;
  /** Called for Enter, Space, click or tap. */
  onActivate?: (detail: PointDetail) => void;
  /** Called when Escape closes the tooltip. */
  onDismiss?: () => void;
  /** Accessible name of the navigation group. */
  label?: string;
}

export interface PointExplorer {
  readonly element: HTMLElement;
  readonly activeId: string | null;
  getActive: () => ExplorerPoint | null;
  /** Replaces the points, keeping the active id when it still exists. */
  setPoints: (points: readonly ExplorerPoint[]) => void;
  /** Selects a point and moves focus into the explorer. */
  focus: (id?: string) => void;
  /** Pointer or touch entry: selects without moving DOM focus. */
  point: (id: string, source?: "pointer" | "touch") => void;
  activate: (id?: string) => void;
  dismiss: () => void;
  destroy: () => void;
}

type Direction = "previous" | "next" | "up" | "down" | "first" | "last";

const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowRight: "next",
  ArrowLeft: "previous",
  ArrowDown: "down",
  ArrowUp: "up",
  Home: "first",
  End: "last",
};

export function createPointExplorer(options: PointExplorerOptions): PointExplorer {
  const { root, marker } = options;
  const status = options.status === undefined ? createLiveStatus() : options.status;
  if (options.status === undefined && status) root.append(status.element);
  let points: ExplorerPoint[] = [];
  let activeId: string | null = null;
  let destroyed = false;

  const previousTabIndex = root.getAttribute("tabindex");
  const previousRole = root.getAttribute("role");
  const previousLabel = root.getAttribute("aria-label");
  root.setAttribute("tabindex", "0");
  root.setAttribute("role", "group");
  if (options.label) root.setAttribute("aria-label", options.label);

  const index = (): Map<string, ExplorerPoint> => new Map(points.map((point) => [point.id, point]));
  const seriesOrder = (): string[] => {
    const order: string[] = [];
    for (const point of points) {
      const key = point.seriesId ?? "";
      if (!order.includes(key)) order.push(key);
    }
    return order;
  };

  const placeMarker = (point: ExplorerPoint | null): void => {
    if (!marker) return;
    if (!point || point.x === undefined || point.y === undefined) {
      marker.setAttribute("hidden", "");
      marker.removeAttribute("data-active");
      return;
    }
    marker.removeAttribute("hidden");
    marker.setAttribute("data-active", point.id);
    const radius = point.radius ?? 6;
    if (marker.tagName.toLowerCase() === "circle") {
      marker.setAttribute("cx", String(point.x));
      marker.setAttribute("cy", String(point.y));
      marker.setAttribute("r", String(radius));
    } else {
      marker.setAttribute("transform", `translate(${point.x} ${point.y})`);
    }
  };

  const detailOf = (point: ExplorerPoint, source: PointDetail["source"]): PointDetail => ({
    id: point.id,
    seriesId: point.seriesId,
    seriesLabel: point.seriesLabel,
    label: point.label,
    value: point.value,
    unit: point.unit,
    source,
  });

  const positionOf = (point: ExplorerPoint): string => {
    const at = points.indexOf(point);
    return points.length > 1 ? `, ${at + 1} of ${points.length}` : "";
  };

  /** Selects a point; announcement is skipped when `silent` (a redraw, not a move). */
  const select = (point: ExplorerPoint, source: PointDetail["source"], silent = false): void => {
    activeId = point.id;
    placeMarker(point);
    options.tooltip?.removeAttribute("hidden");
    if (!silent) {
      // Pointer hover moves the marker, the tooltip and the detail, but it is
      // routine movement: a live region that announced every hovered point
      // would talk over the reader. Keyboard and touch are deliberate and do
      // announce.
      if (source !== "pointer") {
        status?.announce(`${describePoint(detailOf(point, source))}${positionOf(point)}`);
      }
      options.onChange?.(detailOf(point, source));
    }
  };

  const move = (direction: Direction): ExplorerPoint | null => {
    if (points.length === 0) return null;
    const current = activeId === null
      ? (direction === "first" ? points[0] : direction === "last" ? points[points.length - 1] : points[0])
      : points.find((point) => point.id === activeId) ?? points[0];
    const at = points.indexOf(current);
    if (direction === "first") return points[0];
    if (direction === "last") return points[points.length - 1];

    // Left and right move along the series in data order; when the point has
    // no series, or the series has one point, they fall back to the flat order.
    if (direction === "previous" || direction === "next") {
      const seriesPoints = points.filter(
        (point) => (point.seriesId ?? "") === (current.seriesId ?? ""),
      );
      const seriesAt = seriesPoints.indexOf(current);
      const step = direction === "previous" ? -1 : 1;
      if (seriesPoints.length > 1 && seriesAt >= 0) {
        return seriesPoints[seriesAt + step] ?? current;
      }
      return points[Math.min(points.length - 1, Math.max(0, at + step))];
    }

    // Up and down move between series within the same category. Without a
    // grid shape (no category label, or one series only) they fall back to the
    // flat data order so the keys still do something sensible.
    const series = seriesOrder();
    if (current.label !== undefined && series.length > 1) {
      const row = new Map<string, ExplorerPoint>();
      for (const point of points) {
        if (point.label === current.label) row.set(point.seriesId ?? "", point);
      }
      const seriesAt = series.indexOf(current.seriesId ?? "");
      const step = direction === "up" ? -1 : 1;
      for (let cursor = seriesAt + step; cursor >= 0 && cursor < series.length; cursor += step) {
        const candidate = row.get(series[cursor]);
        if (candidate) return candidate;
      }
      return current;
    }
    return points[Math.min(points.length - 1, Math.max(0, at + (direction === "up" ? -1 : 1)))];
  };

  const handleKey = (event: KeyboardEvent): void => {
    if (destroyed) return;
    if (event.key === "Escape") {
      options.tooltip?.setAttribute("hidden", "");
      status?.clear();
      options.onDismiss?.();
      return;
    }
    if (event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
      if (!activeId) return;
      event.preventDefault();
      const point = index().get(activeId);
      if (point) options.onActivate?.(detailOf(point, "keyboard"));
      return;
    }
    const direction = KEY_DIRECTIONS[event.key];
    if (!direction) return;
    const target = move(direction);
    if (!target) return;
    event.preventDefault();
    if (target.id === activeId) return;
    select(target, "keyboard");
  };

  const onKeyDown = (event: KeyboardEvent): void => handleKey(event);

  const onFocus = (): void => {
    if (activeId !== null) return;
    const first = points[0];
    if (first) select(first, "keyboard");
  };

  root.addEventListener("keydown", onKeyDown);
  root.addEventListener("focus", onFocus);

  const explorer: PointExplorer = {
    element: root,
    get activeId() {
      return activeId;
    },
    getActive: () => (activeId === null ? null : index().get(activeId) ?? null),
    setPoints(next) {
      points = [...next];
      const kept = activeId === null ? null : index().get(activeId) ?? null;
      if (kept) {
        // Re-place the marker without announcing: a refresh is not a move.
        placeMarker(kept);
      } else {
        activeId = null;
        placeMarker(null);
      }
    },
    focus(id) {
      const point = id === undefined ? points[0] : index().get(id);
      if (!point) return;
      root.focus();
      if (point.id !== activeId) select(point, "keyboard");
      else placeMarker(point);
    },
    point(id, source = "pointer") {
      const point = index().get(id);
      if (!point || point.id === activeId) return;
      select(point, source);
    },
    activate(id) {
      const point = id === undefined ? (activeId === null ? null : index().get(activeId) ?? null) : index().get(id);
      if (!point) return;
      options.onActivate?.(detailOf(point, "pointer"));
    },
    dismiss() {
      options.tooltip?.setAttribute("hidden", "");
      status?.clear();
      options.onDismiss?.();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      root.removeEventListener("keydown", onKeyDown);
      root.removeEventListener("focus", onFocus);
      if (previousTabIndex === null) root.removeAttribute("tabindex");
      else root.setAttribute("tabindex", previousTabIndex);
      if (previousRole === null) root.removeAttribute("role");
      else root.setAttribute("role", previousRole);
      if (previousLabel === null) root.removeAttribute("aria-label");
      else root.setAttribute("aria-label", previousLabel);
      placeMarker(null);
      if (options.status === undefined) status?.destroy();
    },
  };

  explorer.setPoints(options.points);
  return explorer;
}
