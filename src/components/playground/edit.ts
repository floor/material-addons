// A playground's edited code, applied to its live component (the owner, 2026-11-28: the code can be edited; the
// preview shows the Web Components code's edits). Only what the edit changed is applied, by comparing it with the
// code as served: an attribute changed, added or removed, or the content rewritten. What the edit leaves alone (the
// playground's own state on the element: open, expanded, its data-playground-* wiring) stays as it is.

/** The markup's elements, parsed inert. Scripts and inline handlers are dropped. */
function inert(markup: string): Element[] {
  const template = document.createElement('template');
  template.innerHTML = markup;
  for (const script of template.content.querySelectorAll('script')) script.remove();
  for (const element of template.content.querySelectorAll('*')) {
    for (const { name } of [...element.attributes]) if (/^on/i.test(name)) element.removeAttribute(name);
  }
  return [...template.content.children];
}

/** The markup's component: the last one, as what opens it (a button, a tooltip's target) is written before it. */
function parse(markup: string): Element | null {
  const elements = inert(markup);
  return elements.filter(node => node.localName.includes('-')).at(-1) ?? elements[0] ?? null;
}

const attributesOf = (element: Element) => new Map([...element.attributes].map(({ name, value }) => [name, value]));
const normalize = (markup: string) => markup.replace(/>\s+</g, '><').trim();

/**
 * Applies an edit of an element's markup to the live element it describes, found in `root` by its tag. Returns
 * whether anything was applied (false when the edit names another element, or changes nothing).
 */
export function applyEdit(root: Element, original: string, edited: string): boolean {
  if (normalize(original) === normalize(edited)) return false;
  const before = parse(original);
  const after = parse(edited);
  if (!before || !after || before.localName !== after.localName) return false;
  const live = root.querySelector(after.localName);
  if (!live) return false;
  const was = attributesOf(before);
  const now = attributesOf(after);
  for (const [name, value] of now) if (was.get(name) !== value) live.setAttribute(name, value);
  for (const name of was.keys()) if (!now.has(name)) live.removeAttribute(name);
  if (normalize(before.innerHTML) !== normalize(after.innerHTML) && !mapContent(before, after, live)) live.replaceChildren(...after.childNodes);
  return true;
}

/**
 * The same for a set (several elements of the code, one beside the other): each element of the edited code goes to
 * the live one in its place. One the edit adds has no place in the figure, and one it removes stays.
 */
export function applySetEdit(root: Element, original: string, edited: string): boolean {
  if (normalize(original) === normalize(edited)) return false;
  const elements = (markup: string) => inert(markup).filter(node => node.localName.includes('-'));
  const was = elements(original), now = elements(edited);
  if (!was.length || was.length !== now.length) return false;
  let applied = false;
  now.forEach((after, index) => {
    const before = was[index]!, tag = after.localName;
    if (before.localName !== tag || before.isEqualNode(after)) return;
    const live = [...root.querySelectorAll(tag)][now.slice(0, index).filter(node => node.localName === tag).length];
    if (!live) return;
    const old = attributesOf(before), next = attributesOf(after);
    for (const [name, value] of next) if (old.get(name) !== value) live.setAttribute(name, value);
    for (const name of old.keys()) if (!next.has(name)) live.removeAttribute(name);
    if (normalize(before.innerHTML) !== normalize(after.innerHTML) && !mapContent(before, after, live)) live.replaceChildren(...after.childNodes);
    applied = true;
  });
  return applied;
}

/** An element's tags in document order: its structure, which an edit of texts or attributes keeps. */
const skeleton = (element: Element) => [...element.querySelectorAll('*')].map(node => node.localName).join();
/** Its text runs with something in them, in document order. */
const textsOf = (root: Node) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.textContent!.trim()) texts.push(node as Text);
  return texts;
};

/**
 * An edit that keeps the content's structure, mapped onto the live content, which keeps its own look (the figure
 * is styled and has icons the code leaves out; the owner, 2026-11-28): a changed text goes to the live text that
 * read the same, a changed attribute of a component (m-button) to the same component by order. False when the
 * structure changed, or a change finds no place: the caller then replaces the content.
 */
function mapContent(before: Element, after: Element, live: Element): boolean {
  if (skeleton(before) !== skeleton(after)) return false;
  const was = textsOf(before), now = textsOf(after);
  if (was.length !== now.length) return false;
  const liveTexts = textsOf(live).filter(text => !text.parentElement?.closest('svg'));
  const used = new Set<Text>();
  const changes: [Text, string][] = [];
  for (let index = 0; index < was.length; index++) {
    const from = was[index]!.textContent!.trim(), to = now[index]!.textContent!.trim();
    // Another framework's edit may have changed the live text already: the one in the same place then.
    const target = liveTexts.find(text => !used.has(text) && text.textContent!.trim() === from)
      ?? (liveTexts.length === was.length && !used.has(liveTexts[index]!) ? liveTexts[index] : undefined);
    if (!target) return false;
    used.add(target);
    const shown = target.textContent!.trim();
    if (from !== to) changes.push([target, shown ? target.textContent!.replace(shown, () => to) : to]);
  }
  const components = (root: Element) => [...root.querySelectorAll('*')].filter(node => node.localName.includes('-'));
  const beforeParts = components(before), afterParts = components(after);
  const attributeChanges: [Element, Map<string, string>, Map<string, string>][] = [];
  for (let index = 0; index < afterParts.length; index++) {
    const tag = afterParts[index]!.localName;
    const order = afterParts.slice(0, index).filter(node => node.localName === tag).length;
    const target = [...live.querySelectorAll(tag)][order];
    if (!target) return false;
    attributeChanges.push([target, attributesOf(beforeParts[index]!), attributesOf(afterParts[index]!)]);
  }
  for (const [text, value] of changes) text.textContent = value;
  for (const [target, was, now] of attributeChanges) {
    for (const [name, value] of now) if (was.get(name) !== value) target.setAttribute(name, value);
    for (const name of was.keys()) if (!now.has(name)) target.removeAttribute(name);
  }
  return true;
}

const kebab = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2').toLowerCase();
/** A component's name in the frameworks' code, as its element: BottomSheet and MBottomSheet are m-bottom-sheet. */
const elementOf = (name: string) => { const tag = kebab(name); return tag.startsWith('m-') ? tag : `m-${tag}`; };

/** A prop's value as written (`"text"`, `{196}`, `{true}`, `{'text'}`, Vue's `"196"` under `:`), as an attribute's. */
function valueOf(raw: string | undefined, bound: boolean): string | null | undefined {
  if (raw === undefined) return '';
  let value = raw;
  if (value.startsWith('{')) { value = value.slice(1, -1).trim(); bound = true; } else value = value.slice(1, -1);
  if (!bound) return value;
  if (value === 'false' || value === 'undefined' || value === 'null') return null;
  if (value === 'true') return '';
  const quoted = /^(['"`])([\s\S]*)\1$/.exec(value);
  if (quoted) return quoted[2]!;
  return /^-?[\d.]+$/.test(value) ? value : undefined;
}

/** A component tag's props, as its element's attributes. */
function attributesIn(props: string): string[] {
  const attributes: string[] = [];
  for (const match of props.matchAll(/([:@]?)([A-Za-z_][\w:.-]*)(?:\s*=\s*("[^"]*"|'[^']*'|\{[^}]*\}))?/g)) {
    const [, prefix, prop, raw] = match;
    if (prefix === '@' || /^on[A-Z:]/.test(prop!) || prop!.startsWith('bind:') || prop!.startsWith('v-')) continue;
    const value = valueOf(raw, prefix === ':');
    if (value === null || value === undefined) continue;
    const attribute = prop === 'className' ? 'class' : kebab(prop!);
    attributes.push(value === '' ? attribute : `${attribute}="${value.replace(/"/g, '&quot;')}"`);
  }
  return attributes;
}

/**
 * The React, Solid, Svelte or Vue code with its component tags as elements, for the preview (the owner, 2026-11-28),
 * and for a surface that rebuilds itself from its code (SURFACE_EVENTS.EDIT). Handlers and values that are not plain are left out; Vue's template is unwrapped.
 */
export function componentMarkup(code: string): string {
  // The frameworks' slots (Vue's `<template #media>`, Svelte's `{#snippet media()}`): their content, in its place.
  return code.replace(/<\/?template\b[^>]*>/g, '').replace(/\{#snippet [^}]*\}|\{\/snippet\}/g, '').replace(/\bclassName=/g, 'class=')
    .replace(/<(\/?)(M?[A-Z][A-Za-z0-9]*)\b((?:[^>"'{]|"[^"]*"|'[^']*'|\{[^}]*\})*?)(\/?)>/g, (_, closing: string, name: string, props: string, selfClosing: string) => {
      const element = elementOf(name);
      if (closing) return `</${element}>`;
      const attributes = attributesIn(props);
      return `<${element}${attributes.length ? ` ${attributes.join(' ')}` : ''}>${selfClosing ? `</${element}>` : ''}`;
    });
}
