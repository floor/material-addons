// The component side of the property block's contract, for a catalog surface that opens and closes (a dialog,
// a menu, a sheet, a snackbar). The surface lives in its element's shadow root (catalog/surface.ts):
//
//   const kit = surfaceKit(host);            // host: the element made in the shadow root
//   kit.onOpenRequest(() => open());         // the block's open button
//   kit.announce(true) / kit.announce(false) // when it opens, when it closes
//   kit.onEdit(markup => true);              // the code was edited: true when the surface shows it
//   kit.settle(() => open());                // the first open, as the page loads: already open, no transition
//
// The block (features.ts, withOpenable) does the rest: the open button off while open, the block's height kept
// once it closed, focus back to the button.
import { registerStyles } from 'material/elements';
import { SURFACE_EVENTS, type SurfaceEdit, type SurfaceState } from './constants';

/** Transitions and animations off inside a surface while it settles (its shadow root's styles take this name). */
export const SETTLE_STYLES = 'playground-settle';
const SETTLE_CLASS = 'playground-surface--settling';
registerStyles({ [SETTLE_STYLES]: `.${SETTLE_CLASS},.${SETTLE_CLASS} *{transition:none!important;animation:none!important}` });

export interface SurfaceKit {
  /** Tells the block the surface opened or closed. */
  announce(open: boolean): void;
  /** Runs `open` when the block asks for it again; returns the undo. */
  onOpenRequest(open: () => void): () => void;
  /** Runs `apply` with the edited code as markup, when the code view closes; true says the surface shows it. */
  onEdit(apply: (markup: string) => boolean): () => void;
  /** Runs `open` with transitions off until it has painted (two frames): the page loads with it open. */
  settle(open: () => void): void;
}

export function surfaceKit(host: HTMLElement): SurfaceKit {
  // The element the page holds: the shadow root's host, once the surface is in it.
  const outer = () => {
    const root = host.getRootNode();
    return root instanceof ShadowRoot ? root.host as HTMLElement : host;
  };
  return {
    announce(open) {
      outer().dispatchEvent(new CustomEvent<SurfaceState>(SURFACE_EVENTS.STATE, { detail: { open }, bubbles: true, composed: true }));
    },
    onOpenRequest(open) {
      let target: HTMLElement | undefined;
      const listen = () => { target = outer(); target.addEventListener(SURFACE_EVENTS.OPEN, open); };
      // Mounted in its shadow root after this call: listen once it is there.
      if (host.isConnected) listen(); else queueMicrotask(listen);
      return () => target?.removeEventListener(SURFACE_EVENTS.OPEN, open);
    },
    onEdit(apply) {
      let target: HTMLElement | undefined;
      const onEdit = (event: Event) => { if (apply((event as CustomEvent<SurfaceEdit>).detail.markup)) event.preventDefault(); };
      const listen = () => { target = outer(); target.addEventListener(SURFACE_EVENTS.EDIT, onEdit); };
      if (host.isConnected) listen(); else queueMicrotask(listen);
      return () => target?.removeEventListener(SURFACE_EVENTS.EDIT, onEdit);
    },
    settle(open) {
      host.classList.add(SETTLE_CLASS);
      open();
      requestAnimationFrame(() => requestAnimationFrame(() => host.classList.remove(SETTLE_CLASS)));
    },
  };
}
