import type { ListVariant } from "material/components/list";
import { createVList, type CreateVListConfig, type PluginMethods, type VList, type VListPlugin } from "vlist";
import { materialRows, type PaintListRow, type VirtualListItem } from "./rows";
import { materialStatus, type VirtualListStatusConfig } from "./status";

export interface VirtualListConfig<T extends VirtualListItem = VirtualListItem>
  extends Omit<CreateVListConfig<T>, "classPrefix" | "item" | "padding"> {
  /** Material List presentation. Defaults to standard. */
  variant?: ListVariant;
  /**
   * Size of a row in CSS pixels. Defaults to a fixed 56 px for single-line
   * rows (280 px along the main axis when carousel() is present); with
   * autosize() and neither a fixed size nor an estimate, the adapter writes a
   * 56 px estimatedHeight/estimatedWidth instead and leaves the fixed size
   * unset.
   */
  item?: Omit<CreateVListConfig<T>["item"], "template">;
  /** Text for the data() status area, or false to omit it. */
  status?: VirtualListStatusConfig | false;
  /** Class prefix for the Material List probe and engine classes. Defaults to "mtrl". */
  prefix?: string;
}

/**
 * Read the resolved CSS gap of the core List content. A hidden probe resolves
 * 0, rem and calc() through the browser's computed style; without core styles
 * (unit tests) the caller's variant default is used.
 */
const readGap = (
  container: HTMLElement | string,
  variant: ListVariant,
  horizontal: boolean,
  prefix = "mtrl",
): number | undefined => {
  if (typeof document === "undefined") return undefined;
  const host = typeof container === "string" ? document.querySelector<HTMLElement>(container) : container;
  if (!host) return undefined;
  const probe = document.createElement("div");
  probe.className = variant === "segmented" ? `${prefix}-list ${prefix}-list--segmented` : `${prefix}-list`;
  probe.style.cssText = "position:absolute;visibility:hidden;inline-size:0;block-size:0";
  probe.innerHTML = `<div class="${prefix}-list__content"></div>`;
  host.append(probe);
  const style = getComputedStyle(probe.firstElementChild!);
  const gap = parseFloat(horizontal ? style.columnGap : style.rowGap);
  probe.remove();
  return Number.isFinite(gap) ? gap : undefined;
};

/** Assemble the engine and its Material row hook without wrapping plugin methods. */
export function createVirtualListAdapter<
  T extends VirtualListItem,
  const P extends readonly VListPlugin<T, unknown>[],
>(
  paint: PaintListRow<T>,
  { variant = "standard", item, status, ...config }: VirtualListConfig<T>,
  plugins: P,
): VList<T> & PluginMethods<P> {
  const prefix = config.prefix || "mtrl";
  const horizontal = config.orientation === "horizontal";
  const main = horizontal ? "width" : "height";
  const estimateKey = horizontal ? "estimatedWidth" : "estimatedHeight";
  const hasAutoSize = plugins.some((plugin) => plugin.name === "autosize");
  const hasCarousel = plugins.some((plugin) => plugin.name === "carousel");
  const defaultSize = hasCarousel ? 280 : 56;
  const size = item?.[main] === undefined && item?.[estimateKey] === undefined
    ? (hasAutoSize ? { [estimateKey]: defaultSize } : { [main]: defaultSize })
    : {};
  const gap = item?.gap ?? readGap(config.container, variant, horizontal, prefix) ?? (variant === "segmented" ? 2 : 0);
  const extra: VListPlugin<T, unknown>[] = [];
  if (status !== false && plugins.some((plugin) => plugin.name === "data")) {
    extra.push(materialStatus<T>(status));
  }
  return createVList(
    {
      ...config,
      classPrefix: `${prefix}-virtual-list-engine`,
      padding: horizontal ? [0, 8, 0, 8] : [8, 0, 8, 0],
      item: { ...size, ...item, gap, template: () => "" },
    },
    [materialRows(variant, paint), ...extra, ...plugins] as unknown as P,
  );
}
