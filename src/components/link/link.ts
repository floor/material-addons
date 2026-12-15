export interface LinkConfig {
  /** Visible link text and accessible name. */
  label: string;
  /** Destination passed to the native href attribute. Relative URLs and fragments are supported. */
  href: string;
  /** Native browsing context target. Omit for the document's default target. */
  target?: string;
}

/** Creates an anchor with Material link styling and native navigation. */
export function createLink({ label, href, target }: LinkConfig): HTMLAnchorElement {
  if (!label.trim()) throw new TypeError("Link requires non-empty text");

  const link = document.createElement("a");
  link.className = "mtrl-link";
  link.textContent = label;
  link.setAttribute("href", href);
  if (target !== undefined) {
    link.target = target;
    if (target.toLowerCase() === "_blank") link.rel = "noopener";
  }
  return link;
}
