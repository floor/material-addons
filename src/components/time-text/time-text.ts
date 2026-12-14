// src/components/time-text/time-text.ts

/**
 * The time text: an inline semantic `<time>` showing the current local time
 * in the caller's locale, time zone and hour cycle. It renders to the nearest
 * minute and reschedules for the next minute boundary. While the owner
 * document is hidden the timer pauses; on return it reads the current time
 * at once and realigns to the next boundary. Routine ticks emit no events
 * and there is no live region.
 */

import { createBase, pipe, withElement, withLifecycle } from "material/core/compose";
import {
  createFormatter,
  createSettings,
  getElementConfig,
  resolveOptions,
  type ResolvedTimeTextOptions,
  type TimeTextSettings,
} from "./config";
import { MINUTE_MS } from "./constants";
import type {
  TimeTextComponent,
  TimeTextConfig,
  TimeTextOptions,
} from "./types";

export type { TimeTextComponent };

interface TimeTextHost {
  element: HTMLElement;
}

interface TimeTextCore {
  update: (next: { options?: TimeTextOptions }) => void;
  setOptions: (options: TimeTextOptions) => void;
  getOptions: () => TimeTextOptions;
  destroy: () => void;
}

const snapshotOptions = (options: ResolvedTimeTextOptions): TimeTextOptions => ({
  locale: Array.isArray(options.locale) ? [...options.locale] : options.locale,
  timeZone: options.timeZone,
  hourCycle: options.hourCycle,
});

const delayToNextMinute = (nowMs: number): number => {
  const remainder = nowMs % MINUTE_MS;
  return remainder === 0 ? MINUTE_MS : MINUTE_MS - remainder;
};

const withTimeTextCore =
  (settings: TimeTextSettings) =>
  (component: TimeTextHost): TimeTextHost & { timeText: TimeTextCore } => {
    const root = component.element as HTMLTimeElement;
    const doc = root.ownerDocument;
    let current = settings;
    let formatter = createFormatter(current.options);
    let timer: ReturnType<typeof setTimeout> | null = null;
    let destroyed = false;

    const clearTimer = (): void => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const render = (now: Date): void => {
      if (destroyed) return;
      root.textContent = formatter.format(now);
      root.setAttribute("datetime", now.toISOString());
    };

    const schedule = (nowMs: number): void => {
      clearTimer();
      if (destroyed || doc.hidden) return;
      timer = setTimeout(() => {
        timer = null;
        tick();
      }, delayToNextMinute(nowMs));
    };

    const tick = (): void => {
      if (destroyed) return;
      if (doc.hidden) {
        clearTimer();
        return;
      }
      const now = new Date();
      render(now);
      schedule(now.getTime());
    };

    const onVisibilityChange = (): void => {
      if (destroyed) return;
      if (doc.hidden) {
        clearTimer();
        return;
      }
      // Returning from hidden: read the current time at once and realign.
      const now = new Date();
      render(now);
      schedule(now.getTime());
    };

    doc.addEventListener("visibilitychange", onVisibilityChange);
    const initial = new Date();
    render(initial);
    schedule(initial.getTime());

    const core: TimeTextCore = {
      update(next) {
        if (destroyed || next.options === undefined) return;
        current = { ...current, options: resolveOptions(next.options, current.options) };
        formatter = createFormatter(current.options);
        const now = new Date();
        render(now);
        schedule(now.getTime());
      },
      setOptions(options) {
        core.update({ options });
      },
      getOptions: () => snapshotOptions(current.options),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearTimer();
        doc.removeEventListener("visibilitychange", onVisibilityChange);
        root.replaceChildren();
        root.removeAttribute("datetime");
      },
    };

    return { ...component, timeText: core };
  };

const withAPI =
  (component: unknown) =>
  (_host: Record<string, unknown>): TimeTextComponent => {
    const core = (component as { timeText: TimeTextCore }).timeText;
    const element = (component as { element: HTMLElement }).element as HTMLTimeElement;
    // Fluent methods answer with the public API, so calls chain.
    const self = (): TimeTextComponent => api;
    const api: TimeTextComponent = {
      element,
      update: (next) => {
        core.update(next);
        return self();
      },
      setOptions: (options) => {
        core.setOptions(options);
        return self();
      },
      getOptions: core.getOptions,
      destroy: () => {
        core.destroy();
      },
    };
    return api;
  };

export const createTimeText = (config: TimeTextConfig = {}): TimeTextComponent => {
  const settings = createSettings(config);
  const built = pipe(
    createBase,
    withElement(getElementConfig(settings)),
    withLifecycle(),
    withTimeTextCore(settings),
  )(settings as never) as TimeTextHost & { timeText: TimeTextCore };
  return withAPI(built)(built as unknown as Record<string, unknown>);
};

export default createTimeText;
