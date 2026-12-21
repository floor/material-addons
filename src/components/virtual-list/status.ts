import { createButton } from "material/components/button";
import { createLoadingIndicator } from "material/components/loading-indicator";
import type { VListItem, VListPlugin } from "vlist";
import { prefixOf } from "./rows";

/** Text shown in the data() status area. */
export interface VirtualListStatusConfig {
  loading?: string;
  empty?: string;
  error?: string;
  retry?: string;
}

const STATUS_DEFAULTS = {
  loading: "Loading items…",
  empty: "No items",
  error: "Could not load items.",
  retry: "Retry",
} as const;

type StatusState = "idle" | "loading" | "empty" | "error";

/**
 * Material status area for the vlist data() plugin: one region presents
 * loading, empty and error with a Retry control; rows are inert placeholders
 * and data() sets the list's aria-busy state.
 */
export function materialStatus<T extends VListItem>(
  messages?: VirtualListStatusConfig,
): VListPlugin<T> {
  const text = { ...STATUS_DEFAULTS, ...messages };
  return {
    name: "material-status",
    priority: 1,
    setup(ctx) {
      const prefix = prefixOf(ctx.config);
      const doc = ctx.dom.root.ownerDocument;
      const region = doc.createElement("div");
      region.className = `${prefix}-virtual-list__status`;
      region.hidden = true;
      region.dataset.state = "idle";
      region.setAttribute("role", "status");
      region.setAttribute("aria-live", "polite");
      const indicator = createLoadingIndicator({ size: 24, ariaLabel: text.loading });
      indicator.stop();
      indicator.element.hidden = true;
      const label = doc.createElement("p");
      label.className = `${prefix}-list__empty ${prefix}-virtual-list__status-text`;
      const retry = createButton({ text: text.retry, variant: "text", size: "xs" });
      retry.element.classList.add(`${prefix}-virtual-list__status-retry`);
      retry.element.hidden = true;
      retry.element.addEventListener("click", () => {
        const load = (ctx.getState().totalItems > 0
          ? ctx.hooks.get("loadVisibleRange")
          : ctx.hooks.get("reload")) as (() => Promise<void>) | undefined;
        if (load) void load().catch(() => {});
      });
      region.append(indicator.element, label, retry.element);
      ctx.dom.root.insertBefore(region, ctx.dom.viewport);

      const show = (next: StatusState) => {
        region.hidden = next === "idle";
        region.dataset.state = next;
        const alert = next === "error";
        region.setAttribute("role", alert ? "alert" : "status");
        region.setAttribute("aria-live", alert ? "assertive" : "polite");
        if (next === "loading") indicator.start();
        else indicator.stop();
        indicator.element.hidden = next !== "loading";
        label.textContent = next === "idle" ? "" : next === "loading" ? text.loading : next === "empty" ? text.empty : text.error;
        retry.element.hidden = !alert;
      };

      const offStart = ctx.emitter.on("load:start", () => show("loading"));
      const offEnd = ctx.emitter.on("load:end", (event) => {
        const total = event.total ?? (ctx.hooks.get("getTotal") as (() => number) | undefined)?.() ?? 0;
        show(total === 0 ? "empty" : "idle");
      });
      const offError = ctx.emitter.on("error", () => show("error"));
      ctx.hooks.onDestroy(() => {
        offStart();
        offEnd();
        offError();
        indicator.destroy();
        retry.destroy();
        region.remove();
      });
    },
  };
}
