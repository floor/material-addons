// src/components/paginator/features/withPageSize.ts

import { createSelect, type SelectComponent } from "material/components/select";
import { PAGINATOR_CLASSES } from "../constants";
import type { PaginatorSettings } from "../config";

export interface PageSizeFeature {
  element: HTMLElement;
  select: SelectComponent;
  /** Draws the options and the selected one */
  sync: (pageSize: number, pageSizes: number[], disabled: boolean) => void;
  /** Removes the listener the control added */
  destroy: () => void;
}

/**
 * The items-per-page control: material's outlined select, with its label and
 * combobox keyboard behavior. The current size stays selectable even when the
 * caller's list omits it.
 */
export const withPageSize = (
  settings: PaginatorSettings,
  getClass: (name: string) => string,
  onChoose: (pageSize: number) => void,
): PageSizeFeature => {
  const element = document.createElement("div");
  element.className = getClass(PAGINATOR_CLASSES.PAGE_SIZE);

  const initialOptions = [
    ...(settings.pageSizes.includes(settings.pageSize) ? settings.pageSizes : [...settings.pageSizes, settings.pageSize]),
  ].map((size) => ({ id: String(size), text: String(size) }));
  const select = createSelect({
    label: settings.pageSizeLabel,
    ariaLabel: settings.pageSizeLabel,
    variant: "outlined",
    density: "compact",
    options: initialOptions,
    value: String(settings.pageSize),
    disabled: settings.disabled,
    class: getClass(PAGINATOR_CLASSES.SELECT),
  });
  let optionsKey = initialOptions.map((option) => option.id).join(",");
  let disabledState = settings.disabled;
  const choose = (event: { value: string | null }): void => {
    const value = Number(event.value);
    if (Number.isFinite(value)) onChoose(value);
  };
  select.on("change", choose);
  element.append(select.element);

  const sync = (pageSize: number, pageSizes: number[], disabled: boolean): void => {
    const options = [...(pageSizes.includes(pageSize) ? pageSizes : [...pageSizes, pageSize])]
      .map((size) => ({ id: String(size), text: String(size) }));
    const key = options.map((option) => option.id).join(",");
    if (key !== optionsKey) {
      optionsKey = key;
      select.setOptions(options);
    }
    select.setValue(String(pageSize));
    if (disabled !== disabledState) {
      disabledState = disabled;
      if (disabled) select.disable();
      else select.enable();
    }
  };

  return {
    element,
    select,
    sync,
    destroy: () => {
      select.off("change", choose);
      select.destroy();
      element.remove();
    },
  };
};
