export interface ScrimConfig {
  /** Whether the overlay is visible initially. Defaults to true. */
  visible?: boolean;
}

/** Creates a decorative overlay sized to its containing block. */
export function createScrim({ visible = true }: ScrimConfig = {}): HTMLDivElement {
  const scrim = document.createElement("div");
  scrim.className = "mtrl-scrim";
  scrim.hidden = !visible;
  scrim.setAttribute("aria-hidden", "true");
  return scrim;
}
