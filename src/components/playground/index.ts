/**
 * @module Playground
 *
 * One value of a component's property, live, in a block of its own (the owner, 2026-11-28): the component, and
 * icon buttons in the block's corners that show while the pointer or keyboard focus is in it: open it again (a
 * component that closes), its code in every framework in its place, and its own light or dark mode. Playgrounds
 * sit one under the other or side by side, and a figure wider than its block is zoomed to fit.
 *
 * Built as material's components are (a pipe of features over createBase, the API last) and free of any page:
 * the icons, the copy, the framework choice and the appearance come in through its config (adapters.ts), so it
 * can move into material-addons as it is. The server renders it (render.ts, server-side rendering); a component
 * that opens and closes keeps its contract (surface.ts); createPlayground takes the markup over in the browser.
 */
import createPlayground from './playground';
export { createPlayground, createPlayground as default };
export { FIRST_FIT, renderPlayground, renderPlaygrounds, type PlaygroundCorner, type PlaygroundTools, type PlaygroundValue, type PlaygroundsOptions } from './render';
export { surfaceKit, SETTLE_STYLES, type SurfaceKit } from './surface';
export { rootAppearance, rootFramework, clipboardCopy, type AppearanceAdapter, type FrameworkAdapter } from './adapters';
export { PLAYGROUND_CLASSES, SURFACE_EVENTS, type SurfaceState } from './constants';
export type { PlaygroundConfig, PlaygroundIcons } from './config';
export type { BlockMode, PlaygroundComponent, PlaygroundEvents } from './types';
