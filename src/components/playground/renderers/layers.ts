// A playground's layers view (the owner, 2026-11-28): each component turned a quarter turn, one by one, in its own
// place; the cards around them stay as they are. A turned component is seen from the side, precisely: each layer
// it draws (a container, a shape, an icon…) is a straight vertical bar at its real elevation (read from its M3
// shadow), in its colour, annotated as M3's elevation figures are: the baseline, a guide and a dimension at each
// elevation, a ruler of dp.
//
// It shows the reality, live: while shown, every bar is measured again each frame, so a layer that moves or
// morphs (a loading indicator's shape) has a bar that follows it. A canvas is measured by what it has drawn: the
// rows its pixels cover. Nothing is projected, so nothing curves. It switches at once, and back.

export interface LayersOptions {
  /** CSS pixels per dp of elevation (default 4). */
  scale?: number;
  /** Every bar's thickness, in CSS pixels (default 6). */
  thickness?: number;
  /** At most this many layers per component (default 5). */
  depth?: number;
}

export interface LayersHandle {
  setSide(side: boolean): Promise<void>;
  isSide(): boolean;
  destroy(): void;
}

/** Where a layer is now, top to bottom in page pixels, and its colour; null when it draws nothing at the moment. */
type Measure = () => { top: number; height: number; color: string } | null;

const transparent = (color: string) => !color || color === 'transparent' || /rgba?\([^)]*,\s*0\)$/.test(color) || /\/\s*0\)$/.test(color);
const visible = (element: Element) => { const rect = element.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility !== 'hidden'; };

/** The components in a card: its custom elements, each once (one inside another turns with it). */
function componentsIn(card: Element): HTMLElement[] {
  const all = [...card.querySelectorAll<HTMLElement>('*')].filter(element => element.localName.includes('-') && visible(element));
  return all.filter(element => !all.some(other => other !== element && other.contains(element)));
}

/** A canvas's drawn rows, from its pixels, mapped to the page; its colour, the first drawn pixel's. */
function canvasMeasure(canvas: HTMLCanvasElement): Measure {
  let context: CanvasRenderingContext2D | null = null;
  try { context = canvas.getContext('2d', { willReadFrequently: true }); } catch { context = null; }
  return () => {
    const rect = canvas.getBoundingClientRect();
    if (!context || !canvas.width || !canvas.height) return { top: rect.top, height: rect.height, color: 'currentColor' };
    let data: Uint8ClampedArray;
    try { data = context.getImageData(0, 0, canvas.width, canvas.height).data; } catch { return { top: rect.top, height: rect.height, color: 'currentColor' }; }
    let first = -1, last = -1, color = '';
    for (let row = 0; row < canvas.height; row++) {
      const start = row * canvas.width * 4;
      for (let index = start + 3; index < start + canvas.width * 4; index += 4) {
        if (data[index]! > 24) {
          if (first < 0) { first = row; color = `rgb(${data[index - 3]}, ${data[index - 2]}, ${data[index - 1]})`; }
          last = row;
          break;
        }
      }
    }
    if (first < 0) return null;
    const scale = rect.height / canvas.height;
    return { top: rect.top + first * scale, height: (last - first + 1) * scale, color };
  };
}

// M3's elevation shadows (material draws them as such): the second shadow's y offset names the level.
const LEVEL_DP: Record<number, number> = { 1: 1, 2: 3, 4: 6, 6: 8, 8: 12 };
/** A layer's elevation in dp, from its box shadow; 0 without one. */
function elevationOf(element: Element): number {
  const shadow = getComputedStyle(element).boxShadow;
  if (!shadow || shadow === 'none') return 0;
  const offsets = [...shadow.matchAll(/(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/g)].map(match => Number(match[2]));
  const key = Math.round(offsets[1] ?? offsets[0] ?? 0);
  return LEVEL_DP[key] ?? key;
}

/** A component's layers from the back: what draws (a background, an image, an SVG, a canvas), in document order
 *  through its shadow root, each with its elevation; the same box twice counts once. */
function layersOf(component: HTMLElement, limit: number): { measure: Measure; dp: number; element: Element; icon: boolean }[] {
  const found: { measure: Measure; dp: number; element: Element; icon: boolean }[] = [];
  const seen = new Set<string>();
  const walk = (root: Element | ShadowRoot) => {
    for (const element of root.children) {
      if (found.length >= limit) return;
      if (visible(element)) {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        const key = [rect.top, rect.left, rect.width, rect.height].map(Math.round).join() + element.localName;
        if (!seen.has(key)) {
          // A canvas draws on its parent's surface: its elevation is the nearest shadow above it.
          if (element instanceof HTMLCanvasElement) { seen.add(key); found.push({ element, icon: false, measure: canvasMeasure(element), dp: elevationOf(element.parentElement ?? element) }); }
          else if (!transparent(style.backgroundColor) || /^(svg|img)$/.test(element.localName)) {
            seen.add(key);
            // An icon (an SVG, an image) is a drawn shape, not a surface: its bar is a third as thick.
            found.push({ element, icon: /^(svg|img)$/.test(element.localName), dp: elevationOf(element), measure: () => {
              const now = element.getBoundingClientRect();
              const color = getComputedStyle(element).backgroundColor;
              return { top: now.top, height: now.height, color: transparent(color) ? getComputedStyle(element).color : color };
            } });
          }
        }
      }
      if (element.shadowRoot) walk(element.shadowRoot);
      walk(element);
    }
  };
  if (component.shadowRoot) walk(component.shadowRoot);
  walk(component);
  return found;
}

/** Whether `outer` holds `inner`, through shadow roots. */
const holds = (outer: Element, inner: Element) => {
  for (let node: Node | null = inner.parentNode; node; node = node instanceof ShadowRoot ? node.host : node.parentNode) if (node === outer) return true;
  return false;
};

const SVG = "http://www.w3.org/2000/svg";
/** Room above a component for its dimensions. */
const NOTE_TOP = 22;
const svg = (name: string, attributes: Record<string, string | number>) => {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
};

export function mountLayers(stage: HTMLElement, options: LayersOptions = {}): LayersHandle {
  const scale = options.scale ?? 4;
  const thickness = options.thickness ?? 6;
  const limit = options.depth ?? 5;
  let overlay: HTMLElement | null = null;
  let turned: HTMLElement[] = [];
  let frame = 0;
  let side = false;
  /** Each component's side view: its baseline's offset from its centre, its bars and its annotations. */
  let views: { component: HTMLElement; origin: number; bars: { element: HTMLElement; measure: Measure; offset: number }[]; notes: SVGSVGElement; signature: string }[] = [];

  const update = (time = performance.now()) => {
    frame = 0;
    if (!overlay) return;
    recheck(time);
    const box = stage.getBoundingClientRect();
    for (const view of views) {
      const rect = view.component.getBoundingClientRect();
      const baseline = rect.left - box.left + rect.width / 2 + view.origin;
      for (const bar of view.bars) {
        const now = bar.measure();
        if (!now || now.height < 1) { bar.element.style.display = 'none'; continue; }
        Object.assign(bar.element.style, { display: '', left: `${baseline + bar.offset}px`, top: `${now.top - box.top}px`, height: `${now.height}px`, background: now.color });
      }
      Object.assign(view.notes.style, { left: `${baseline}px`, top: `${rect.top - box.top - NOTE_TOP}px` });
    }
    frame = requestAnimationFrame(update);
  };

  /** A component's annotations, as M3's elevation figures: the baseline, a dashed guide and a dimension at each
   *  elevation, and a ruler of dp along the bottom. Drawn from the baseline, as tall as the component. */
  const annotate = (height: number, levels: number[]) => {
    const top = NOTE_TOP, ruler = 14, max = Math.max(0, ...levels);
    const width = max * scale + thickness + 24;
    const notes = svg('svg', { class: 'playground__notes', width, height: height + top + ruler + 14, viewBox: `0 ${-top} ${width} ${height + top + ruler + 14}` }) as SVGSVGElement;
    notes.append(svg('line', { x1: 0, y1: -4, x2: 0, y2: height + ruler, class: 'playground__note-base' }));
    levels.filter(dp => dp > 0).forEach((dp, index) => {
      const x = dp * scale;
      notes.append(svg('line', { x1: x, y1: -4, x2: x, y2: height + ruler, class: 'playground__note-guide' }));
      const y = -10 - (index % 2) * 0;
      notes.append(svg('line', { x1: 0, y1: y, x2: x, y2: y, class: 'playground__note-measure' }));
      for (const end of [0, x]) notes.append(svg('line', { x1: end, y1: y - 4, x2: end, y2: y + 4, class: 'playground__note-measure' }));
      const label = svg('text', { x: x / 2, y: y - 5, class: 'playground__note-label' });
      label.textContent = `${dp}dp`;
      notes.append(label);
    });
    for (let dp = 0; dp <= max; dp++) {
      const major = levels.includes(dp);
      notes.append(svg('line', { x1: dp * scale, y1: height + ruler - (major ? 8 : 4), x2: dp * scale, y2: height + ruler, class: 'playground__note-tick' }));
    }
    return notes;
  };

  /** A component's side view: its layers' bars at their elevation, and its annotations. */
  const viewOf = (component: HTMLElement) => {
    const layers = layersOf(component, limit);
    // Each layer at its elevation from the baseline. Seen from the side, layers at one elevation fall on one line
    // (a toolbar's buttons); one drawn on another at the same elevation (a loader's shape on its container)
    // stands just in front of it, by how many it is drawn on.
    const placed = layers.map(layer => {
      const on = layers.filter(other => other !== layer && other.dp === layer.dp && holds(other.element, layer.element)).length;
      return { ...layer, offset: layer.dp * scale + on * thickness };
    });
    const extent = Math.max(thickness, ...placed.map(layer => layer.offset + thickness));
    const bars = placed.map(layer => {
      const element = document.createElement('span');
      element.className = 'playground__layer';
      element.style.width = `${layer.icon ? thickness / 3 : thickness}px`;
      overlay!.append(element);
      return { element, measure: layer.measure, offset: layer.offset };
    });
    const notes = annotate(component.getBoundingClientRect().height, [...new Set([0, ...layers.map(layer => layer.dp)])].sort((x, y) => x - y));
    overlay!.append(notes);
    // The side view centred where the component stands.
    return { component, origin: -extent / 2, bars, notes, signature: signatureOf(component) };
  };
  /** What a component draws now, in short: its layers appear and go (a menu opening), the view follows. */
  const signatureOf = (component: HTMLElement) => layersOf(component, limit).map(layer => layer.dp).join();
  let checked = 0;

  const show = () => {
    overlay = document.createElement('div');
    overlay.className = 'playground__layers';
    overlay.setAttribute('aria-hidden', 'true');
    turned = [...stage.querySelectorAll<HTMLElement>('[data-scene-item]')].flatMap(item => (item.firstElementChild ? componentsIn(item.firstElementChild) : []));
    views = turned.map(viewOf);
    stage.append(overlay);
    stage.classList.add('is-layers');
    // The turned components give way to their side view, unseen but as they are (the owner, 2026-11-28: the view
    // changes no behaviour): they keep running and still answer a press where they stand (the FAB opens its menu),
    // and the bars follow them.
    for (const component of turned) component.style.opacity = '0';
    update();
  };

  /** Every quarter second, a component whose layers changed is drawn again. */
  const recheck = (time: number) => {
    if (time - checked < 250) return;
    checked = time;
    views = views.map(view => {
      if (signatureOf(view.component) === view.signature) return view;
      for (const bar of view.bars) bar.element.remove();
      view.notes.remove();
      return viewOf(view.component);
    });
  };

  const hide = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    overlay?.remove();
    overlay = null;
    views = [];
    stage.classList.remove('is-layers');
    for (const component of turned) component.style.opacity = '';
    turned = [];
  };

  return {
    async setSide(next: boolean) {
      side = next;
      if (next && !overlay) show();
      else if (!next && overlay) hide();
    },
    isSide: () => side,
    destroy: hide,
  };
}
