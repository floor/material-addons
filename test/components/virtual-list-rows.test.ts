import { expect, test } from "bun:test";
import type { PluginContext, VListPlugin } from "vlist";
import { materialRows, type VirtualListItem } from "../../src/components/virtual-list/rows";
import { installDom } from "../utils/dom";

installDom();

type CommitState = Parameters<NonNullable<NonNullable<VListPlugin<VirtualListItem>["hooks"]>["onCommit"]>>[0];

test("paints grouped rows once per write and releases recycled rows", () => {
  const root = document.createElement("div");
  const viewport = document.createElement("div");
  const content = document.createElement("div");
  const host = document.createElement("div");
  root.append(viewport);
  viewport.append(content);
  content.append(host);
  const items = Array.from({ length: 10 }, (_, id) => ({ id, disabled: id === 4 }));
  let mounted: HTMLElement | null = host;
  const lookedUp: number[] = [];
  const disposed: number[] = [];
  const material = materialRows<VirtualListItem>("segmented", (row, item, index) => {
    row.replaceChildren(document.createTextNode(String(item.id)));
    return () => { disposed.push(index); };
  });
  const context = {
    dom: { root, viewport, content, renderedElement: (index: number) => {
      lookedUp.push(index);
      return mounted;
    } },
    items: { at: (index: number) => items[index] },
    hooks: { get: (name: string) => name === "getGroupLayout" ? () => ({
      dataToLayoutIndex: (index: number) => index + 2,
      getGroupAtDataIndex: () => ({ firstDataIndex: 3, count: 3 }),
    }) : undefined },
    config: { classPrefix: "vlist" },
  } as unknown as PluginContext<VirtualListItem>;
  const commit = (index: number) => material.hooks?.onCommit?.({
    totalItems: items.length,
    visibleIndices: new Int32Array([index]),
    visibleCount: 1,
  } as CommitState);
  material.setup?.(context);

  commit(4);
  expect(lookedUp).toEqual([6]);
  expect(viewport.className).toBe("mtrl-list mtrl-list--segmented");
  expect(content.className).toBe("mtrl-list__content");
  expect(host.dataset.segment).toBe("middle");
  expect(host.getAttribute("aria-disabled")).toBe("true");
  const child = host.firstChild;
  host.classList.add("vlist-item--selected");
  commit(4);
  expect(host.firstChild).toBe(child);
  expect(host.classList.contains("mtrl-list__item--selected")).toBe(true);
  expect(disposed).toEqual([]);

  host.replaceChildren();
  commit(4);
  expect(host.textContent).toBe("4");
  expect(disposed).toEqual([4]);

  host.classList.remove("vlist-item--selected");
  commit(5);
  expect(host.textContent).toBe("5");
  expect(host.dataset.segment).toBe("last");
  expect(host.getAttribute("aria-disabled")).toBeNull();
  expect(disposed).toEqual([4, 4]);

  mounted = null;
  commit(5);
  expect(host.classList.contains("mtrl-list__item")).toBe(false);
  expect(host.dataset.segment).toBeUndefined();
  expect(disposed).toEqual([4, 4, 5]);
  material.destroy?.();
  expect(disposed).toEqual([4, 4, 5]);
});
