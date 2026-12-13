import type { EventComponent, LifecycleComponent } from 'material/core/compose';
import type { Parts } from './features';
import type { BlockMode, PlaygroundComponent, PlaygroundEvents } from './types';

type Built = Parts & LifecycleComponent & EventComponent<PlaygroundEvents> & {
  openValue(): void;
  setMode(mode: BlockMode | null): void;
  getMode(): BlockMode;
  showCode(shown: boolean): void;
  isCodeShown(): boolean;
};

/** The public API, last, as material's components add theirs. */
export const withAPI = (component: Built): PlaygroundComponent => ({
  ...component,
  showCode(shown: boolean) { component.showCode(shown); return this; },
  isCodeShown: () => component.isCodeShown(),
  setMode(mode: BlockMode | null) { component.setMode(mode); return this; },
  getMode: () => component.getMode(),
  openValue() { component.openValue(); return this; },
  destroy() {
    for (const cleanup of component.cleanups.splice(0)) cleanup();
    component.lifecycle.destroy?.();
  },
}) as unknown as PlaygroundComponent;
