export interface SurfaceConfig {
  shape?: "none" | "small" | "medium" | "large";
  elevation?: 0 | 1 | 2 | 3 | 4 | 5;
  children?: readonly (Node | string)[];
}

export function createSurface({
  shape = "medium",
  elevation = 0,
  children = [],
}: SurfaceConfig = {}): HTMLDivElement {
  const surface = document.createElement("div");
  surface.className = "mtrl-surface";
  surface.dataset.shape = shape;
  surface.dataset.elevation = String(elevation);
  surface.append(...children);
  return surface;
}
