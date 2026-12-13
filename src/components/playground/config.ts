import { clipboardCopy, rootAppearance, rootFramework, type AppearanceAdapter, type FrameworkAdapter } from './adapters';

/** material's RippleConfig (core/compose), which the package does not export. */
type RippleConfig = { duration?: number };

/**
 * The icons a playground draws, as SVG markup: its own (copy, the copy's acknowledgements, the code, the two
 * modes) and the ones its tools name by key in the markup (`data-icon="alarm"`).
 */
export interface PlaygroundIcons {
  copy: string;
  copied: string;
  failed: string;
  code: string;
  /** Shown in the code view: it switches back to the preview (the owner, 2026-11-28). */
  preview: string;
  /** Shown on a dark playground: it switches to light. */
  light: string;
  /** Shown on a light playground: it switches to dark. */
  dark: string;
  [name: string]: string;
}

export interface PlaygroundConfig {
  /** The server-rendered playground (render.ts) the component takes over. */
  element: HTMLElement;
  icons: PlaygroundIcons;
  /** Copies the code shown (default: the Clipboard API). */
  copy?: (text: string) => Promise<boolean>;
  /** The page's framework choice (default: the root's data-framework). */
  framework?: FrameworkAdapter;
  /** The page's theme and mode (default: the root's data-theme and data-theme-mode). */
  appearance?: AppearanceAdapter;
  /** How long the copy button acknowledges (default 1600 ms). */
  acknowledge?: number;
  /** The framework whose code, edited, the preview shows (default 'html', the Web Components code). */
  liveFramework?: string;
  /** The frameworks whose code is the element written another way (JSX, Vue templates), translated for the
   *  preview (default React, Solid, Svelte, Vue). */
  markupFrameworks?: string[];
  /** The icon buttons' size, material's (default 'xs', the owner, 2026-11-28: small buttons). */
  buttonSize?: 'xs' | 's' | 'm' | 'l' | 'xl';
  rippleConfig?: RippleConfig;
  componentName?: string;
}

export type ResolvedPlaygroundConfig = Required<Pick<PlaygroundConfig, 'copy' | 'framework' | 'appearance' | 'acknowledge' | 'buttonSize' | 'liveFramework' | 'markupFrameworks'>> & PlaygroundConfig;

export const createPlaygroundConfig = (config: PlaygroundConfig): ResolvedPlaygroundConfig => ({
  rippleConfig: { duration: 400 },
  componentName: 'playground',
  copy: clipboardCopy,
  framework: rootFramework(),
  appearance: rootAppearance(),
  acknowledge: 1600,
  buttonSize: 'xs',
  liveFramework: 'html',
  markupFrameworks: ['react', 'solid', 'svelte', 'vue'],
  ...config,
});
