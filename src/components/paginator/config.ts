// src/components/paginator/config.ts

import type { withElement } from "material/core/compose";
import { PAGINATOR_CLASSES, PAGINATOR_DEFAULTS } from "./constants";
import type { PaginatorConfig, PaginatorLook } from "./types";

export const defaultConfig: PaginatorConfig = {
  look: PAGINATOR_DEFAULTS.LOOK,
  page: PAGINATOR_DEFAULTS.PAGE,
  pageSize: PAGINATOR_DEFAULTS.PAGE_SIZE,
  pageSizes: [...PAGINATOR_DEFAULTS.PAGE_SIZES],
  total: PAGINATOR_DEFAULTS.TOTAL,
  maxDots: PAGINATOR_DEFAULTS.MAX_DOTS,
  disabled: PAGINATOR_DEFAULTS.DISABLED,
  ariaLabel: PAGINATOR_DEFAULTS.ARIA_LABEL,
  pageSizeLabel: PAGINATOR_DEFAULTS.PAGE_SIZE_LABEL,
  prevLabel: PAGINATOR_DEFAULTS.PREV_LABEL,
  nextLabel: PAGINATOR_DEFAULTS.NEXT_LABEL,
  class: undefined,
  componentName: PAGINATOR_DEFAULTS.COMPONENT_NAME,
};

export interface PaginatorSettings extends PaginatorConfig {
  look: PaginatorLook;
  pageSize: number;
  pageSizes: number[];
  total: number;
  maxDots: number;
  disabled: boolean;
  ariaLabel: string;
  pageSizeLabel: string;
  prevLabel: string;
  nextLabel: string;
  componentName: string;
}

/** The caller's configuration with the defaults filled in */
export const createBaseConfig = (config: PaginatorConfig = {}): PaginatorSettings => {
  const settings = { ...defaultConfig, ...config } as PaginatorSettings;
  settings.look = settings.look === "dots" ? "dots" : "range";
  const maxDots = Number(settings.maxDots);
  settings.maxDots = Number.isFinite(maxDots) && maxDots >= 1 ? Math.floor(maxDots) : PAGINATOR_DEFAULTS.MAX_DOTS;
  return settings;
};

export const getElementConfig = (settings: PaginatorSettings): Parameters<typeof withElement>[0] => {
  const prefix = PAGINATOR_DEFAULTS.PREFIX;
  const lookClass = settings.look === "dots" ? PAGINATOR_CLASSES.LOOK_DOTS : PAGINATOR_CLASSES.LOOK_RANGE;
  const className = [`${prefix}-${PAGINATOR_CLASSES.ROOT}`, `${prefix}-${lookClass}`, settings.class].filter(
    (name): name is string => Boolean(name),
  );
  return {
    tag: "nav",
    componentName: settings.componentName,
    className,
    attributes: { "aria-label": settings.ariaLabel },
    interactive: true,
  };
};
