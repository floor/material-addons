// src/components/paginator/paginator.ts

/**
 * The paginator: a small standalone component with two looks.
 *
 * `range` shows an Items per page select, the live range line and previous and
 * next icon buttons. `dots` shows previous, one dot per page within a sliding
 * capped window, and next. Both use material's icon button and select parts
 * and M3 tokens.
 *
 * The paginator is an exception the naming guide records: `page` is a
 * positional model, like carousel `index`, not `value`. `setPage` is the
 * silent setter; `goTo` is the guarded command that the controls call.
 */

import { createBase, pipe, withDisabled, withElement, withEvents, withLifecycle } from "material/core/compose";
import type { SelectComponent } from "material/components/select";
import { PAGINATOR_CLASSES, PAGINATOR_DEFAULTS, PAGINATOR_EVENTS, PAGINATOR_MODIFIERS } from "./constants";
import { createBaseConfig, getElementConfig, type PaginatorSettings } from "./config";
import { withDots, type DotsFeature } from "./features/withDots";
import { withNavigation, type NavigationFeature } from "./features/withNavigation";
import { withPageSize, type PageSizeFeature } from "./features/withPageSize";
import { getApiConfig, withAPI } from "./api";
import type {
  PaginatorBeforeChangeEvent,
  PaginatorChangeEvent,
  PaginatorComponent,
  PaginatorConfig,
  PaginatorEvents,
  PaginatorRange,
} from "./types";

export type { PaginatorComponent };

/** What the API, the element and the features read from the paginator */
export interface PaginatorCore {
  settings: PaginatorSettings;
  state: { page: number; pageSize: number; total: number; disabled: boolean };
  pageSize?: PageSizeFeature;
  navigation: NavigationFeature;
  dots?: DotsFeature;
  select?: SelectComponent;
  range?: HTMLElement;
  /** The guarded move; emits beforechange, then change when it commits */
  goTo: (page: number) => boolean;
  /** Silent writes: model and DOM, no events */
  setPage: (page: number) => void;
  setPageSize: (pageSize: number) => void;
  setPageSizes: (pageSizes: number[]) => void;
  setTotal: (total: number) => void;
  getPageSizes: () => number[];
  getPageCount: () => number;
  getRange: () => PaginatorRange;
  /** Every committed state change, silent ones included, for the element */
  stateListeners: Array<() => void>;
  destroy: () => void;
}

interface PaginatorHost {
  element: HTMLElement;
  getClass: (name: string) => string;
  emit: (event: string, data?: unknown) => void;
  disabled: { enable: () => void; disable: () => void; isDisabled: () => boolean };
}

const positive = (value: unknown): number | undefined => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 1 ? Math.floor(number) : undefined;
};

const withPaginationCore =
  (settings: PaginatorSettings) =>
  (component: PaginatorHost): PaginatorHost & { paginator: PaginatorCore } => {
    const state = {
      page: positive(settings.page) ?? PAGINATOR_DEFAULTS.PAGE,
      pageSize: positive(settings.pageSize) ?? PAGINATOR_DEFAULTS.PAGE_SIZE,
      total: Number.isFinite(Number(settings.total)) ? Math.max(0, Math.floor(Number(settings.total))) : 0,
      disabled: settings.disabled === true || component.disabled.isDisabled(),
    };
    let pageSizes = [...settings.pageSizes];
    let destroyed = false;
    const stateListeners: Array<() => void> = [];

    const callbacks: Partial<Record<keyof PaginatorEvents, (event: never) => void>> = settings.on ?? {};
    const direct: Partial<Record<string, ((event: never) => void) | undefined>> = {
      [PAGINATOR_EVENTS.BEFORE_CHANGE]: settings.onBeforeChange,
      [PAGINATOR_EVENTS.CHANGE]: settings.onChange,
    };
    const emit = <T>(name: string, payload: T): T => {
      component.emit(name, payload as unknown as Record<string, unknown>);
      (callbacks[name as keyof PaginatorEvents] as ((event: T) => void) | undefined)?.(payload);
      direct[name]?.(payload as never);
      return payload;
    };

    const getPageCount = (): number => Math.max(1, Math.ceil(state.total / state.pageSize));
    const getRange = (): PaginatorRange => {
      const start = state.total === 0 ? 0 : (state.page - 1) * state.pageSize + 1;
      const end = Math.min(state.page * state.pageSize, state.total);
      return { start, end, total: state.total, page: state.page, pageSize: state.pageSize };
    };

    const root = component.element;

    const range = settings.look === "range" ? document.createElement("p") : undefined;
    if (range) {
      range.className = component.getClass(PAGINATOR_CLASSES.RANGE);
      range.setAttribute("aria-live", "polite");
      range.setAttribute("aria-atomic", "true");
    }

    const pageSize = settings.look === "range"
      ? withPageSize(settings, component.getClass, (chosen) => {
        if (destroyed || state.disabled) return;
        const next = positive(chosen);
        if (!next || next === state.pageSize) {
          pageSize!.sync(state.pageSize, pageSizes, state.disabled);
          return;
        }
        if (!propose(1, next)) pageSize!.sync(state.pageSize, pageSizes, state.disabled);
      })
      : undefined;
    const navigation = withNavigation(
      settings, component.getClass, () => state.page, (target) => void goTo(target),
    );
    const dots = settings.look === "dots"
      ? withDots(settings, component.getClass, (target) => void goTo(target))
      : undefined;

    if (dots) root.append(navigation.prev.element, dots.element, navigation.next.element);
    else root.append(pageSize!.element, range!, navigation.prev.element, navigation.next.element);

    const drawRange = (): void => {
      if (!range) return;
      const current = getRange();
      range.textContent = settings.formatRange?.(current) ?? `${current.start}–${current.end} of ${current.total}`;
    };
    const refresh = (): void => {
      const pageCount = getPageCount();
      state.page = Math.min(Math.max(1, state.page), pageCount);
      pageSize?.sync(state.pageSize, pageSizes, state.disabled);
      navigation.sync(state.page, pageCount, state.disabled);
      dots?.sync(state.page, pageCount, state.disabled);
      root.classList.toggle(component.getClass(PAGINATOR_MODIFIERS.DISABLED), state.disabled);
      drawRange();
      stateListeners.forEach((listener) => listener());
    };

    /**
     * The user path: the proposal is vetoable, and only then does the model
     * commit. Returns whether it committed.
     */
    const propose = (page: number, size: number): boolean => {
      if (destroyed || state.disabled) return false;
      const pageCount = Math.max(1, Math.ceil(state.total / size));
      const target = Math.min(Math.max(1, Math.floor(page)), pageCount);
      if (target === state.page && size === state.pageSize) return false;
      let prevented = false;
      const payload: PaginatorBeforeChangeEvent = {
        page: target,
        pageSize: size,
        previousPage: state.page,
        previousPageSize: state.pageSize,
        preventDefault: () => {
          prevented = true;
        },
        get defaultPrevented() {
          return prevented;
        },
      };
      emit(PAGINATOR_EVENTS.BEFORE_CHANGE, payload);
      if (prevented) return false;
      const previousPage = state.page;
      const previousPageSize = state.pageSize;
      state.page = target;
      state.pageSize = size;
      refresh();
      const detail: PaginatorChangeEvent = { page: state.page, pageSize: state.pageSize, previousPage, previousPageSize };
      emit(PAGINATOR_EVENTS.CHANGE, detail);
      return true;
    };

    const goTo = (page: number): boolean => {
      const target = positive(page);
      if (destroyed || !target || state.disabled || target > getPageCount()) return false;
      if (target === state.page) return false;
      return propose(target, state.pageSize);
    };

    refresh();

    const core: PaginatorCore = {
      settings,
      state,
      pageSize,
      navigation,
      dots,
      select: pageSize?.select,
      range,
      goTo,
      setPage: (page) => {
        const next = positive(page);
        if (!next) return;
        state.page = Math.min(next, getPageCount());
        refresh();
      },
      setPageSize: (size) => {
        const next = positive(size);
        if (!next) return;
        state.pageSize = next;
        state.page = Math.min(state.page, getPageCount());
        refresh();
      },
      setPageSizes: (sizes) => {
        pageSizes = sizes.filter((size) => positive(size) !== undefined).map((size) => positive(size)!);
        refresh();
      },
      getPageSizes: () => [...pageSizes],
      setTotal: (total) => {
        const number = Number(total);
        state.total = Number.isFinite(number) ? Math.max(0, Math.floor(number)) : 0;
        state.page = Math.min(state.page, getPageCount());
        refresh();
      },
      getPageCount,
      getRange,
      stateListeners,
      destroy: () => {
        destroyed = true;
        pageSize?.destroy();
        navigation.destroy();
        dots?.destroy();
        stateListeners.length = 0;
      },
    };

    return { ...component, paginator: core };
  };

export const createPaginator = (config: PaginatorConfig = {}): PaginatorComponent => {
  const settings = createBaseConfig(config);
  const built = pipe(
    createBase,
    withEvents(),
    withElement(getElementConfig(settings)),
    withDisabled(settings),
    withLifecycle(),
    withPaginationCore(settings),
  )(settings as never) as PaginatorHost & { paginator: PaginatorCore };
  return withAPI(getApiConfig(built))(built as unknown as Record<string, unknown>) as unknown as PaginatorComponent;
};

export default createPaginator;
