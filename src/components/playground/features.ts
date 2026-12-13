import type { BaseComponent, ElementComponent } from 'material/core/compose';
import createButton from 'material/components/button';
import createIconButton from 'material/components/icon-button';
import createMenu from 'material/components/menu';
import createTooltip from 'material/components/tooltip';
import { PLAYGROUND_CLASSES as C, SURFACE_EVENTS, type SurfaceEdit, type SurfaceState } from './constants';
import type { PlaygroundConfig, ResolvedPlaygroundConfig } from './config';
import type { BlockMode } from './types';
import type { PlaygroundStep } from './render';
import { applyEdit, applySetEdit, componentMarkup} from './edit';
import { fitFigure } from './fit';

type IconButton = ReturnType<typeof createIconButton>;
/** What the features share: the element, what to undo on destroy, and the block's icon buttons by kind. */
export interface Parts extends ElementComponent {
  cleanups: (() => void)[];
  tools: Partial<Record<'open' | 'code' | 'mode' | 'turn', IconButton>>;
  emit?: (event: string, data?: unknown) => void;
  on?: (event: 'code', handler: (data: { shown: boolean }) => void) => unknown;
}

/** Takes over the server-rendered block (render.ts): the component's element is the existing one. */
export const withAdoptedElement = (config: PlaygroundConfig) => <T extends BaseComponent>(component: T): T & Parts => ({
  ...component,
  element: config.element,
  cleanups: [],
  tools: {},
  addClass(...classes: string[]) { config.element.classList.add(...classes); return this; },
  destroy() { /* the page owns the markup */ },
});

/**
 * The block's icon buttons, made material's standard icon buttons from the server's placeholders
 * (<button class="playground__tool …" data-icon>): the open button at the top left, the code at the top right,
 * the mode at the bottom left. The open button starts off when the server says so (its value shows open).
 */
export const withTools = (config: ResolvedPlaygroundConfig) => <T extends Parts>(component: T): T => {
  for (const placeholder of component.element.querySelectorAll<HTMLButtonElement>(`:scope > .${C.CORNER} > button.${C.TOOL}`)) {
    const kind = placeholder.classList.contains(C.OPEN) ? 'open' : placeholder.classList.contains(C.CODE) ? 'code' : placeholder.classList.contains(C.TURN) ? 'turn'
      : placeholder.classList.contains(C.OPTION) ? 'option' : 'mode';
    const button = createIconButton({
      icon: config.icons[placeholder.dataset.icon ?? ''] ?? '', ariaLabel: placeholder.getAttribute('aria-label') ?? '',
      // The open button is the block's main action: tonal (the owner, 2026-11-28); an option's, filled, so on and
      // off read apart on any stage (M3's filled toggle: primary when on); the others standard.
      variant: kind === 'open' ? 'tonal' : kind === 'option' ? 'filled' : 'standard', size: config.buttonSize, toggle: kind === 'code' || kind === 'turn' || kind === 'option', class: placeholder.className, disabled: placeholder.disabled,
    });
    for (const name of ['aria-controls', 'aria-expanded', 'aria-pressed', 'data-playground-steps', 'data-playground-option', 'data-playground-target']) {
      const value = placeholder.getAttribute(name);
      if (value !== null) button.element.setAttribute(name, value);
    }
    placeholder.replaceWith(button.element);
    // A block has several option buttons: withOptions finds them by their class.
    if (kind !== 'option') component.tools[kind] = button;
    component.cleanups.push(() => button.destroy());
  }
  return component;
};

/** Sent on the block when an option button turns its option on or off: the code view shows that code. */
const OPTIONS_EVENT = 'playground-options';

/**
 * The option buttons (render.ts, `options`): each sets its boolean attribute on the figure's element (`loop` on
 * <m-carousel>, which rebuilds itself with it) and the block notes the options on, for the code view.
 */
export const withOptions = <T extends Parts>(component: T): T => {
  const block = component.element;
  const buttons = [...block.querySelectorAll<HTMLElement>(`:scope > .${C.CORNER} > .${C.OPTION}`)];
  if (!buttons.length) return component;
  const targetOf = (button: HTMLElement) => block.querySelector<HTMLElement>(button.dataset.playgroundTarget ?? '');
  const note = () => {
    block.dataset.playgroundOptions = buttons.filter(button => button.getAttribute('aria-pressed') === 'true')
      .map(button => button.dataset.playgroundOption!).sort().join(' ');
    block.dispatchEvent(new CustomEvent(OPTIONS_EVENT));
  };
  const onClick = (event: Event) => {
    const button = event.currentTarget as HTMLElement;
    const attribute = button.dataset.playgroundOption;
    const target = targetOf(button);
    if (!attribute || !target) return;
    const on = !target.hasAttribute(attribute);
    target.toggleAttribute(attribute, on);
    button.setAttribute('aria-pressed', String(on));
    note();
  };
  // Each button's name in material's plain tooltip, under it (the owner, 2026-12-04).
  const tooltips = buttons.map(button => createTooltip({ text: button.getAttribute('aria-label') ?? '', variant: 'plain', target: button, position: 'bottom' }));
  for (const button of buttons) {
    // As the figure is served: an option its element already has starts on.
    const on = !!button.dataset.playgroundOption && !!targetOf(button)?.hasAttribute(button.dataset.playgroundOption);
    button.setAttribute('aria-pressed', String(on));
    button.addEventListener('click', onClick);
  }
  note();
  component.cleanups.push(() => {
    for (const button of buttons) button.removeEventListener('click', onClick);
    for (const tooltip of tooltips) tooltip.destroy();
  });
  return component;
};

/** Material's icon button reads its state from the attribute and from its class: both, or the look stays. */
const setDisabled = (button: IconButton | undefined, disabled: boolean) => {
  if (!button) return;
  button.element.disabled = disabled;
  button.element.classList.toggle('mtrl-icon-button--disabled', disabled);
};

/**
 * The component shown, when it opens and closes (SURFACE_EVENTS): the open button is off while it is open, the
 * block keeps its height once it closed (its overlay gone), and the open button asks it to open again; focus
 * comes back to that button when the component closes with focus inside.
 */
export const withOpenable = (config: ResolvedPlaygroundConfig) => <T extends Parts>(component: T): T & { openValue(): void } => {
  const block = component.element;
  // A figure's images are part of a screen, not files to drag out (the owner, 2026-11-28); CSS stops the drag in
  // Chromium and WebKit (playground.css), this in Firefox.
  const noDrag = (event: DragEvent) => { if (event.target instanceof HTMLImageElement) event.preventDefault(); };
  block.addEventListener('dragstart', noDrag);
  component.cleanups.push(() => block.removeEventListener('dragstart', noDrag));
  const button = component.tools.open;
  const steps = JSON.parse(button?.element.dataset.playgroundSteps ?? 'null') as PlaygroundStep[] | null;
  const surface = () => block.querySelector<HTMLElement>(`[${C.SURFACE}="events"]`);
  // A material element shown as itself (<m-side-sheet data-playground-surface="attribute" open>): its open
  // attribute is its state, and setting it opens it again; no code of its own.
  const element = block.querySelector<HTMLElement>(`[${C.SURFACE}="attribute"]`);
  const state = (open: boolean, focused: boolean) => {
    if (steps) return;
    if (!open) {
      block.style.minHeight = `${block.getBoundingClientRect().height}px`;
      setDisabled(component.tools.open, false);
      if (focused) component.tools.open?.element.focus({ preventScroll: true });
    } else setDisabled(component.tools.open, true);
  };
  const onState = (event: Event) => {
    const { open } = (event as CustomEvent<SurfaceState>).detail;
    const inside = surface()?.shadowRoot?.activeElement ?? (surface()?.contains(document.activeElement) ? document.activeElement : null);
    state(open, !!inside);
  };
  block.addEventListener(SURFACE_EVENTS.STATE, onState);
  let observer: MutationObserver | undefined;
  if (element) {
    let open = element.hasAttribute('open');
    observer = new MutationObserver(() => {
      if (element.hasAttribute('open') === open) return;
      open = !open;
      state(open, element.contains(document.activeElement) || document.activeElement === document.body);
    });
    observer.observe(element, { attributes: true, attributeFilter: ['open'] });
  }
  // A modal figure's scrim, drawn beside the element (data-playground-scrim): a press on it closes the element, as
  // a modal sheet's scrim does.
  const scrim = element ? block.querySelector<HTMLElement>(`[${C.SCRIM}]`) : null;
  const onScrim = () => element?.removeAttribute('open');
  scrim?.addEventListener('click', onScrim);
  component.cleanups.push(() => scrim?.removeEventListener('click', onScrim));
  // With steps, the button loops through the element's states (the owner, 2026-11-28): it shows the step after
  // the state the element is in, however it got there (the button, a drag, its close button, the scrim, Escape).
  const stateOf = (target: HTMLElement) => !target.hasAttribute('open') ? 'closed'
    : steps?.find(step => step.to !== 'open' && step.to !== 'closed' && target.hasAttribute(step.to))?.to ?? 'open';
  const nextStep = () => {
    if (!element || !steps) return undefined;
    const index = steps.findIndex(step => step.to === stateOf(element));
    return steps[(index + 1) % steps.length];
  };
  const showStep = () => {
    const step = nextStep();
    if (!step || !button) return;
    button.icon.setIcon(config.icons[step.icon] ?? '');
    button.element.setAttribute('aria-label', step.label);
  };
  let stepObserver: MutationObserver | undefined;
  if (element && steps) {
    stepObserver = new MutationObserver(showStep);
    stepObserver.observe(element, { attributes: true, attributeFilter: ['open', ...steps.map(step => step.to).filter(to => to !== 'open' && to !== 'closed')] });
    showStep();
  }
  const onOpen = () => {
    const step = nextStep();
    if (element && step) {
      for (const other of steps!) if (other.to !== 'open' && other.to !== 'closed') element.toggleAttribute(other.to, other.to === step.to);
      element.toggleAttribute('open', step.to !== 'closed');
    } else if (element) element.setAttribute('open', '');
    else surface()?.dispatchEvent(new CustomEvent(SURFACE_EVENTS.OPEN));
  };
  component.tools.open?.element.addEventListener('click', onOpen);
  component.cleanups.push(() => stepObserver?.disconnect());
  component.cleanups.push(() => { observer?.disconnect(); block.removeEventListener(SURFACE_EVENTS.STATE, onState); component.tools.open?.element.removeEventListener('click', onOpen); });
  return { ...component, openValue: onOpen };
};

/** A figure waits this long for its components at most: a script that never comes does not hide it for good. */
const DRAWN_WITHIN = 6000;
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));

/** Once the block is about a viewport away, as its components load (catalog.ts): the wait for them starts there. */
const near = (block: Element) => new Promise<void>(resolve => {
  const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); resolve(); } }, { rootMargin: '100% 0px' });
  observer.observe(block);
});

/**
 * Once every component in a figure is drawn: server-rendered (its shadow root in the markup), its stylesheets
 * loaded; or defined, for one that is not. Then its size two frames running, for what places itself as it mounts.
 */
async function whenDrawn(figure: Element): Promise<void> {
  const until = performance.now() + DRAWN_WITHIN;
  const components = () => [figure, ...figure.querySelectorAll('*')].filter(node => node.localName.includes('-') && !/-(item|option|suggestion)$|^m-(radio|chip|tab|segment)$/.test(node.localName));
  const drawn = (node: Element) => {
    if (customElements.get(node.localName)) return !!node.shadowRoot;
    return !!node.shadowRoot && [...node.shadowRoot.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].every(link => link.sheet);
  };
  while (performance.now() < until && !components().every(drawn)) await nextFrame();
  // And at its size: a component may still place its parts (a field's supporting text).
  for (let still = 0, size = ''; still < 2 && performance.now() < until;) {
    await nextFrame();
    const { width, height } = figure.getBoundingClientRect(), now = `${Math.round(width)} ${Math.round(height)}`;
    still = now === size ? still + 1 : 0;
    size = now;
  }
}

/**
 * The content keeps its width: a figure wider than its block (a phone's screen in a row of two) is zoomed down
 * to fit, never the page made wider (the owner, 2026-11-28). Room is kept on each side for the icon buttons.
 */
export const withFit = <T extends Parts>(component: T): T => {
  const block = component.element;
  // A scene lays its items out itself (withRenderer).
  if (block.dataset.playgroundRenderer) { block.dataset.playgroundFitted = ''; return component; }
  const content = fitFigure(block);
  if (!content) { block.dataset.playgroundFitted = ''; return component; }
  let frame = 0;
  // A picker that changes inside a block of the same size (a date picker switched to its input, a time picker to its
  // fields) keeps the zoom it had, so it does not grow (the owner, 2026-12-03); a new size, or a new figure, fits afresh.
  let held: { node: HTMLElement; size: string; zoom: string } | null = null;
  let drawn = false;
  // Not while the code covers it, nor while the height moves: the figure is measured in its own block's height.
  const fit = () => {
    frame = 0;
    if (block.classList.contains(C.IS_CODE) || block.getAnimations().length) return;
    const size = `${block.clientWidth}x${block.clientHeight}`;
    const node = fitFigure(block);
    if (!node) { held = null; return; }
    if (held && held.node === node && held.size === size && held.zoom && (parseFloat(node.style.zoom) || 1) > parseFloat(held.zoom)) node.style.zoom = held.zoom;
    held = drawn && node.matches('.property-picker, :has(.property-picker)') ? { node, size, zoom: node.style.zoom } : null;
  };
  // Fitted, then shown once every component in it is drawn (playground.css keeps it hidden until then): no glimpse
  // of it unzoomed or of a component's bare content on load (the owner, 2026-11-28 and 2026-11-29). A figure the
  // server drew may be shown already (firstFit).
  let live = true;
  void near(block).then(() => whenDrawn(content)).then(() => {
    if (!live) return;
    drawn = true;
    fit();
    block.dataset.playgroundFitted = '';
  });
  component.cleanups.push(() => { live = false; });
  const observer = new ResizeObserver(() => { if (!frame) frame = requestAnimationFrame(fit); });
  observer.observe(block);
  // And its content: a figure that draws after the first fit (a catalog surface) has its size only then.
  observer.observe(content);
  component.cleanups.push(() => { observer.disconnect(); cancelAnimationFrame(frame); });
  return component;
};

/**
 * The block's own light or dark mode, on the page's theme: the theme sheets' selectors are attributes, so
 * material's colours follow on the block alone. The button names the mode it switches to.
 */
export const withMode = (config: ResolvedPlaygroundConfig) => <T extends Parts>(component: T): T & { setMode(mode: BlockMode | null): void; getMode(): BlockMode } => {
  const { appearance } = config;
  const pageMode = () => appearance.mode();
  const pageTheme = () => appearance.theme();
  const block = component.element;
  const button = component.tools.mode;
  const getMode = (): BlockMode => (block.dataset.themeMode as BlockMode | undefined) ?? pageMode();
  const show = () => {
    if (block.dataset.themeMode) { block.dataset.theme = pageTheme(); block.dataset.themeContrast = appearance.contrast?.() ?? 'standard'; }
    if (!button) return;
    const dark = getMode() === 'dark';
    button.icon.setIcon(dark ? config.icons.light : config.icons.dark);
    button.element.setAttribute('aria-label', `Show this block in ${dark ? 'light' : 'dark'} mode`);
  };
  const setMode = (mode: BlockMode | null) => {
    if (!mode || mode === pageMode()) { delete block.dataset.themeMode; delete block.dataset.theme; delete block.dataset.themeContrast; }
    else { block.dataset.themeMode = mode; block.dataset.theme = pageTheme(); block.dataset.themeContrast = appearance.contrast?.() ?? 'standard'; }
    show();
    component.emit?.('mode', { mode: block.dataset.themeMode ? mode : null });
  };
  const onClick = () => setMode(getMode() === 'dark' ? 'light' : 'dark');
  button?.element.addEventListener('click', onClick);
  component.cleanups.push(appearance.subscribe(show), () => button?.element.removeEventListener('click', onClick));
  show();
  return { ...component, setMode, getMode };
};

/** A set's block while it shows its code, at least, in px. */
const SET_CODE_HEIGHT = 320;
/** The block's height from the preview's to the code's, and back: M3's emphasized easing, no overshoot under the page. */
const HEIGHT_MOTION: KeyframeAnimationOptions = { duration: 300, easing: 'cubic-bezier(0.2, 0, 0, 1)' };

interface LazyCodeItem { framework: string; html: string; options?: string }
const lazyCodeRequests = new Map<string, Promise<LazyCodeItem[]>>();
function fetchLazyCode(url: string): Promise<LazyCodeItem[]> {
  let pending = lazyCodeRequests.get(url);
  if (!pending) {
    pending = fetch(url, { headers: { Accept: 'application/json' } })
      .then(async response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json() as { codes?: LazyCodeItem[] };
        if (!Array.isArray(payload.codes) || !payload.codes.length) throw new Error('Empty code payload');
        return payload.codes;
      })
      .catch(error => {
        lazyCodeRequests.delete(url);
        throw error;
      });
    lazyCodeRequests.set(url, pending);
  }
  return pending;
}

/**
 * The code in the value's place, filling the block; it follows the site's mode, so the block's own mode waits
 * until the value is back. One pre per framework: the site's framework shows (vanilla when it has no other).
 * Overview figures lazy-load their code payload on hover/focus prefetch or open.
 */
export const withCodeView = (config: ResolvedPlaygroundConfig) => <T extends Parts>(component: T): T & { showCode(shown: boolean): void; isCodeShown(): boolean } => {
  const { framework, appearance } = config;
  const block = component.element;
  const button = component.tools.code;
  const view = document.getElementById(button?.element.getAttribute('aria-controls') ?? '');
  if (!view) return { ...component, showCode() {}, isCodeShown: () => false };
  const pres = [...view.querySelectorAll<HTMLPreElement>(':scope > pre[data-framework]')];
  const codeUrl = view.dataset.codeUrl;
  const developHref = view.dataset.developHref;
  let loaded = pres.length > 0 || !codeUrl;
  let destroyed = false;
  let statusEl: HTMLParagraphElement | null = null;
  let retryBtn: ReturnType<typeof createButton> | null = null;

  const shownPre = () => pres.find(pre => !pre.hidden) ?? pres[0];
  // With option buttons, a pre per set of options on (render.ts): the one for the options on now.
  const optionsOn = () => block.dataset.playgroundOptions ?? '';
  const ofOptions = (pre: HTMLPreElement) => pre.dataset.options === undefined || pre.dataset.options === optionsOn();
  const showFramework = () => {
    const mine = pres.filter(ofOptions);
    const wanted = mine.some(pre => pre.dataset.framework === framework.get()) ? framework.get() : mine[0]?.dataset.framework;
    for (const pre of pres) pre.hidden = !ofOptions(pre) || pre.dataset.framework !== wanted;
  };
  block.addEventListener(OPTIONS_EVENT, showFramework);
  component.cleanups.push(() => block.removeEventListener(OPTIONS_EVENT, showFramework));
  const copy = createCopy(config, () => shownPre()?.textContent ?? '');
  view.append(copy.element);
  // The code can be edited (the owner, 2026-11-28); back to the preview, the live framework's edit (the Web
  // Components code, config.liveFramework) is applied to the component (edit.ts). Each pre keeps what it served.
  const isSet = !!block.querySelector('[data-playground-set]');
  const markupOf = (pre: HTMLPreElement, code: string) => pre.dataset.framework === config.liveFramework ? code
    : config.markupFrameworks.includes(pre.dataset.framework ?? '') ? componentMarkup(code) : null;
  const served = new Map<HTMLPreElement, string>();
  const applied = new Map<HTMLPreElement, string | null>();
  const offered = new Map<HTMLPreElement, string>();
  const registerPre = (pre: HTMLPreElement) => {
    const text = pre.textContent ?? '';
    served.set(pre, text);
    applied.set(pre, markupOf(pre, text));
    offered.set(pre, text);
    pre.contentEditable = 'plaintext-only';
    pre.spellcheck = false;
    pre.setAttribute('aria-label', `${pre.dataset.framework} code, editable`);
  };
  for (const pre of pres) registerPre(pre);

  const clearStatus = () => {
    retryBtn?.destroy();
    retryBtn = null;
    statusEl?.remove();
    statusEl = null;
  };
  const showLoading = () => {
    clearStatus();
    statusEl = document.createElement('p');
    statusEl.className = 'playground__status-message';
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');
    statusEl.textContent = 'Loading code…';
    view.insertBefore(statusEl, copy.element);
  };
  const showError = () => {
    clearStatus();
    statusEl = document.createElement('p');
    statusEl.className = 'playground__status-message playground__status-message--error';
    statusEl.setAttribute('role', 'alert');
    statusEl.append('Could not load code. ');
    retryBtn = createButton({ text: 'Retry', variant: 'text', size: 'xs' });
    retryBtn.element.classList.add('playground__retry');
    retryBtn.on('click', () => { void loadCode(true); });
    statusEl.append(retryBtn.element);
    if (developHref) {
      statusEl.append(' · ');
      const link = document.createElement('a');
      link.className = 'text-link';
      link.href = developHref;
      link.textContent = 'Develop tab';
      statusEl.append(link);
    }
    view.insertBefore(statusEl, copy.element);
  };

  let inFlight: Promise<void> | null = null;
  const loadCode = (interactive: boolean): Promise<void> => {
    if (loaded || !codeUrl) return Promise.resolve();
    if (interactive) showLoading();
    if (!inFlight) {
      inFlight = fetchLazyCode(codeUrl).then(items => {
        if (destroyed || loaded) return;
        for (const item of items) {
          const pre = document.createElement('pre');
          pre.className = 'playground__source';
          pre.dataset.framework = item.framework;
          if (item.options !== undefined) pre.dataset.options = item.options;
          pre.hidden = true;
          pre.innerHTML = item.html;
          registerPre(pre);
          pres.push(pre);
          view.insertBefore(pre, copy.element);
        }
        loaded = true;
        clearStatus();
        showFramework();
      }).catch(() => {
        if (!destroyed && isCodeShown()) showError();
      }).finally(() => {
        inFlight = null;
      });
    }
    return inFlight;
  };

  // A surface of its own (surface.ts) is offered the whole code and rebuilds itself from it.
  const offer = (pre: HTMLPreElement): boolean => {
    const code = pre.textContent ?? '';
    const surface = block.querySelector(`[${C.SURFACE}="events"]`);
    const html = pre.dataset.framework === config.liveFramework;
    if (!surface || code === offered.get(pre) || (!html && !config.markupFrameworks.includes(pre.dataset.framework ?? ''))) return false;
    offered.set(pre, code);
    return !surface.dispatchEvent(new CustomEvent<SurfaceEdit>(SURFACE_EVENTS.EDIT, { detail: { markup: html ? code : componentMarkup(code) }, cancelable: true }));
  };
  const isCodeShown = () => !view.hidden;
  let motion: Animation | undefined;
  const showCode = (shown: boolean) => {
    if (shown === isCodeShown()) return;
    const pre = shownPre();
    const before = pre ? applied.get(pre) : null;
    if (!shown && pre && !offer(pre) && before != null) {
      const edited = markupOf(pre, pre.textContent ?? '');
      const figure = [...block.children].find(child => child !== view && !child.classList.contains(C.CORNER));
      // Applied, the edit becomes this framework's baseline: a further edit applies only what changes then.
      if (edited && figure && (isSet ? applySetEdit : applyEdit)(figure, before, edited)) applied.set(pre, edited);
    }
    // The block keeps its height; a set's stage is low and its code long, so it grows to show some of it.
    // Its height moves from where it is, mid-motion too, to where it goes.
    const from = block.getBoundingClientRect().height;
    motion?.cancel();
    const height = block.getBoundingClientRect().height;
    block.style.height = shown ? `${isSet && block.querySelector('figure') ? Math.max(height, SET_CODE_HEIGHT) : height}px` : '';
    view.hidden = !shown;
    block.classList.toggle(C.IS_CODE, shown);
    if (shown && !loaded && codeUrl) void loadCode(true);
    if (!shown && !block.dataset.playgroundRenderer) fitFigure(block);
    const to = block.getBoundingClientRect().height;
    if (Math.abs(from - to) > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) motion = block.animate({ height: [`${from}px`, `${to}px`] }, HEIGHT_MOTION);
    if (shown && block.dataset.themeMode) {
      block.dataset.ownMode = block.dataset.themeMode;
      delete block.dataset.themeMode; delete block.dataset.theme; delete block.dataset.themeContrast;
    } else if (!shown && block.dataset.ownMode) {
      block.dataset.themeMode = block.dataset.ownMode; block.dataset.theme = appearance.theme(); block.dataset.themeContrast = appearance.contrast?.() ?? 'standard';
      delete block.dataset.ownMode;
    }
    button?.element.setAttribute('aria-expanded', String(shown));
    // The button names where it leads: the code, or back to the preview.
    button?.icon.setIcon(shown ? config.icons.preview : config.icons.code);
    button?.element.setAttribute('aria-label', shown ? 'Show the preview' : 'Show the code');
    component.emit?.('code', { shown });
  };
  const onClick = () => showCode(!isCodeShown());
  const prefetch = () => { if (!loaded && codeUrl) void loadCode(false); };
  button?.element.addEventListener('click', onClick);
  button?.element.addEventListener('pointerenter', prefetch);
  button?.element.addEventListener('focus', prefetch);
  showFramework();
  component.cleanups.push(
    framework.subscribe(showFramework),
    () => {
      destroyed = true;
      clearStatus();
      motion?.cancel();
      copy.destroy();
      button?.element.removeEventListener('click', onClick);
      button?.element.removeEventListener('pointerenter', prefetch);
      button?.element.removeEventListener('focus', prefetch);
    },
  );
  return { ...component, showCode, isCodeShown };
};

/**
 * The code view's copy button: material's standard icon button, which copies the code shown and acknowledges for
 * a moment with a check in the success colour (--playground-success), or a cross in the error colour.
 */
function createCopy(config: ResolvedPlaygroundConfig, text: () => string) {
  const button = createIconButton({ icon: config.icons.copy, ariaLabel: 'Copy code', variant: 'standard', size: config.buttonSize, class: `${C.COPY} ${C.REVEAL}` });
  const element = button.element;
  let reset: ReturnType<typeof setTimeout> | undefined;
  const settle = () => { button.icon.setIcon(config.icons.copy); delete element.dataset.state; element.setAttribute('aria-label', 'Copy code'); };
  const onClick = async () => {
    const ok = await config.copy(text());
    button.icon.setIcon(ok ? config.icons.copied : config.icons.failed);
    element.dataset.state = ok ? 'copied' : 'failed';
    element.setAttribute('aria-label', ok ? 'Copied' : 'Copy failed');
    clearTimeout(reset);
    reset = setTimeout(settle, config.acknowledge);
  };
  element.addEventListener('click', onClick);
  return { element, destroy() { clearTimeout(reset); element.removeEventListener('click', onClick); button.destroy(); } };
}

/**
 * The code view's framework button: its icon the site framework's logo, material's dense menu of the
 * frameworks, logo and name. While it is open the block's buttons stay shown. The choice is the page's (config.framework), so every code view
 * follows.
 */
export const withFrameworkMenu = (config: ResolvedPlaygroundConfig) => <T extends Parts>(component: T): T => {
  const { framework } = config;
  const placeholder = component.element.querySelector<HTMLButtonElement>(`.${C.CODE_VIEW} > button.${C.FRAMEWORK}`);
  if (!placeholder) return component;
  const logos = new Map([...placeholder.parentElement!.querySelectorAll<HTMLElement>(`.${C.FRAMEWORKS} > [data-framework]`)]
    .map(logo => [logo.dataset.framework!, { label: logo.dataset.label!, svg: logo.innerHTML }]));
  const current = () => (logos.has(framework.get()) ? framework.get() : [...logos.keys()][0] ?? '');
  const button = createIconButton({ icon: logos.get(current())?.svg ?? '', ariaLabel: 'Framework', variant: 'standard', size: config.buttonSize, class: placeholder.className });
  button.element.setAttribute('aria-haspopup', 'menu');
  placeholder.replaceWith(button.element);
  const menu = createMenu({ opener: button.element, class: 'playground__framework-menu', items: [...logos].map(([id, { label, svg }]) => ({ id, text: label, icon: svg })), position: 'bottom-start', dense: true } as never);
  // The menu may open outside the block: the pointer leaves the block to reach it.
  menu.on?.('open', () => component.element.setAttribute('data-playground-menu', ''));
  const closed = () => component.element.removeAttribute('data-playground-menu');
  menu.on?.('close', closed);
  // The code view hidden, its menu goes with it.
  component.on?.('code', ({ shown }) => { if (!shown) menu.close(); });
  const show = () => {
    const id = current();
    button.icon.setIcon(logos.get(id)?.svg ?? '');
    button.element.setAttribute('aria-label', `Framework: ${logos.get(id)?.label ?? id}`);
    menu.setSelected?.(id);
  };
  menu.on?.('select', (event: { itemId?: string; item?: { id?: string } }) => {
    const id = event?.itemId ?? event?.item?.id;
    if (!id) return;
    framework.set(id);
  });
  show();
  component.cleanups.push(framework.subscribe(show), () => { menu.destroy(); closed(); button.destroy(); });
  return component;
};

/**
 * A playground with a layers view (data-playground-renderer="layers"): its button shows each item from the side,
 * every layer a straight bar at its elevation (renderers/layers.ts), and back; at once, with no transition. The
 * view's code loads on the first press.
 */
export const withRenderer = <T extends Parts>(component: T): T => {
  const stage = component.element;
  if (stage.dataset.playgroundRenderer !== 'layers') return component;
  const button = component.tools.turn;
  if (!button) return component;
  let handle: Promise<import('./renderers/layers').LayersHandle> | undefined;
  const onClick = async () => {
    handle ??= import('./renderers/layers').then(({ mountLayers }) => mountLayers(stage));
    const scene = await handle;
    const side = !scene.isSide();
    button.element.setAttribute('aria-pressed', String(side));
    button.element.setAttribute('aria-label', side ? 'Show the front' : 'Show each part at its elevation');
    await scene.setSide(side);
  };
  // Turning is no press outside the scene's open components (a FAB menu stays open).
  const keep = (event: Event) => event.stopPropagation();
  button.element.addEventListener('pointerdown', keep);
  button.element.addEventListener('mousedown', keep);
  button.element.addEventListener('click', onClick);
  component.cleanups.push(() => {
    button.element.removeEventListener('pointerdown', keep);
    button.element.removeEventListener('mousedown', keep);
    button.element.removeEventListener('click', onClick);
    void handle?.then(scene => scene.destroy());
  });
  return component;
};
