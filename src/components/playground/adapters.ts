// What a playground needs from the page it lives on, as adapters (config.ts): the page's framework choice and
// its appearance (theme and mode). The defaults read and write the page root's attributes (data-framework,
// data-theme, data-theme-mode), as material's theme sheets match them; one observer serves every playground.

/** The framework the code view shows, chosen once for the whole page. */
export interface FrameworkAdapter {
  get(): string;
  set(framework: string): void;
  /** Calls `listener` when the choice changes; returns the undo. */
  subscribe(listener: () => void): () => void;
}

/** The page's theme and mode, which a playground's own mode switches from. */
export interface AppearanceAdapter {
  mode(): 'light' | 'dark';
  theme(): string;
  contrast?(): string;
  subscribe(listener: () => void): () => void;
}

type Listener = () => void;
const listeners = new Set<Listener>();
let observer: MutationObserver | null = null;
/** One observer on the page root for every playground; it runs while one listens. */
export function watchRoot(listener: Listener): () => void {
  listeners.add(listener);
  if (!observer) {
    observer = new MutationObserver(() => { for (const each of listeners) each(); });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-theme-mode', 'data-theme-contrast', 'data-framework'] });
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) { observer?.disconnect(); observer = null; }
  };
}

const root = () => document.documentElement;

/** The page root's data-framework; the choice is saved under `storageKey` when one is given. */
export function rootFramework(storageKey?: string): FrameworkAdapter {
  return {
    get: () => root().dataset.framework ?? 'vanilla',
    set(framework) {
      root().dataset.framework = framework;
      if (storageKey) try { localStorage.setItem(storageKey, framework); } catch { /* Storage may be unavailable. */ }
    },
    subscribe: watchRoot,
  };
}

/** The page root's data-theme-mode and data-theme. */
export function rootAppearance(): AppearanceAdapter {
  return {
    mode: () => (root().dataset.themeMode === 'dark' ? 'dark' : 'light'),
    theme: () => root().dataset.theme ?? '',
    contrast: () => root().dataset.themeContrast ?? 'standard',
    subscribe: watchRoot,
  };
}

/** The Clipboard API; false when it refuses. */
export async function clipboardCopy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
