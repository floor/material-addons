import type { ListVariant } from "material/components/list";
import { createVList, type CreateVListConfig, type PluginMethods, type VList, type VListPlugin } from "vlist";
import { materialRows, type PaintListRow, type VirtualListItem } from "./rows";

export interface VirtualListConfig<T extends VirtualListItem = VirtualListItem>
  extends Omit<CreateVListConfig<T>, "classPrefix" | "item" | "padding"> {
  /** Material List presentation. Defaults to standard. */
  variant?: ListVariant;
  /** Size of a row in CSS pixels. Defaults to 56 for single-line rows. */
  item?: Omit<CreateVListConfig<T>["item"], "template">;
}

/** Assemble the engine and its Material row hook without wrapping plugin methods. */
export function createVirtualListAdapter<
  T extends VirtualListItem,
  const P extends readonly VListPlugin<T, unknown>[],
>(
  paint: PaintListRow<T>,
  { variant = "standard", item, ...config }: VirtualListConfig<T>,
  plugins: P,
): VList<T> & PluginMethods<P> {
  const horizontal = config.orientation === "horizontal";
  const size = horizontal ? { width: 56 } : { height: 56 };
  return createVList(
    {
      ...config,
      classPrefix: "mtrl-virtual-list-engine",
      padding: horizontal ? [0, 8, 0, 8] : [8, 0, 8, 0],
      item: { ...size, ...item, gap: item?.gap ?? (variant === "segmented" ? 2 : 0), template: () => "" },
    },
    [materialRows(variant, paint), ...plugins] as const,
  );
}
