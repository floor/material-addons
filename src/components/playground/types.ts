import type { ElementComponent, EventComponent, LifecycleComponent } from 'material/core/compose';

export type BlockMode = 'light' | 'dark';

export interface PlaygroundEvents {
  /** The code view opened or closed. */
  code: (event: { shown: boolean }) => void;
  /** The block's own mode changed (null: the page's again). */
  mode: (event: { mode: BlockMode | null }) => void;
}

export interface PlaygroundComponent extends ElementComponent, LifecycleComponent, EventComponent<PlaygroundEvents> {
  /** Shows or hides the code in the value's place. */
  showCode(shown: boolean): this;
  isCodeShown(): boolean;
  /** The block's own mode, or the page's with null. */
  setMode(mode: BlockMode | null): this;
  getMode(): BlockMode;
  /** Asks the shown component to open again (a closed dialog). */
  openValue(): this;
}
