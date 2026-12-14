// test/utils/fake-timers.ts - deterministic fake clock and timer queue for
// components that schedule work, without wall-clock waits.
//
// bun:test's setSystemTime controls Date/new Date/Intl formatting; Bun does
// not mock timers, so this queue replaces setTimeout/clearTimeout while the
// clock is installed and fires due callbacks in order as the clock advances.
import { setSystemTime } from "bun:test";

export interface FakeTimers {
  /** Advances the clock by ms, firing every timer due on the way. */
  advance: (ms: number) => void;
  /** Number of timers currently scheduled. */
  pending: () => number;
  /** The current fake epoch milliseconds. */
  now: () => number;
  /** Restores timers and the system clock. */
  uninstall: () => void;
}

export function installFakeTimers(start: Date | number | string): FakeTimers {
  let now = new Date(start).getTime();
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const realSetTimeout = globalThis.setTimeout;
  const realClearTimeout = globalThis.clearTimeout;
  setSystemTime(new Date(now));

  globalThis.setTimeout = ((fn: (...args: unknown[]) => void, delay?: number, ...args: unknown[]) => {
    const id = nextId++;
    timers.set(id, {
      at: now + Math.max(0, Number(delay) || 0),
      fn: () => fn(...args),
    });
    return id as unknown as ReturnType<typeof setTimeout>;
  }) as typeof setTimeout;
  globalThis.clearTimeout = ((id: unknown) => {
    timers.delete(Number(id));
  }) as typeof clearTimeout;

  const advance = (ms: number): void => {
    const target = now + ms;
    while (true) {
      let dueId: number | null = null;
      let dueAt = Infinity;
      for (const [id, timer] of timers) {
        if (timer.at <= target && timer.at < dueAt) {
          dueAt = timer.at;
          dueId = id;
        }
      }
      if (dueId === null) break;
      const timer = timers.get(dueId)!;
      timers.delete(dueId);
      now = timer.at;
      setSystemTime(new Date(now));
      timer.fn();
    }
    now = target;
    setSystemTime(new Date(now));
  };

  return {
    advance,
    pending: () => timers.size,
    now: () => now,
    uninstall() {
      globalThis.setTimeout = realSetTimeout;
      globalThis.clearTimeout = realClearTimeout;
      timers.clear();
      setSystemTime();
    },
  };
}
