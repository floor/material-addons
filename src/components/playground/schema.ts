// A playground group's spec, as JSON (the owner, 2026-11-28): what a page declares, and what render.ts draws.
// A group is the values of one property, each a playground; the page resolves each value's content (its own
// markup or a named template) and its code, then renders. validatePlaygroundGroup reads untrusted JSON.
import { LAYOUTS, type PlaygroundLayoutRef } from './layouts';
import type { PlaygroundCorner, PlaygroundTools } from './render';

export interface PlaygroundValueSpec {
  /** The value's id within its group (`small`), and its name when it has no other. */
  label: string;
  /** Its name in the legend and the open button's label. */
  name?: string;
  /** The component's options for this value: its code in every framework comes from them. */
  config?: Record<string, unknown>;
  /**
   * Where the preview must differ from its code, and why. By default they are the same: the preview is the element
   * its code writes (the owner, 2026-11-30). `set` is over the options, in the preview only; test/playground.test.ts
   * allows these differences and no other.
   */
  preview?: { set: Record<string, unknown>; because: string };
  /** The vanilla code written out, where the value needs more than its config. */
  vanilla?: string;
  /** What the page shows: a named template and its settings, resolved by the page. */
  content?: { template: string; [setting: string]: unknown };
  /** This value's buttons and layout, over the group's. */
  tools?: PlaygroundTools;
  layout?: PlaygroundLayoutRef;
  /** Its background: the dotted stage (default), or none, keeping its place's own. */
  background?: 'dots' | 'none';
}

export interface PlaygroundGroupSpec {
  /** The property's key (its section's id), title and sentence. */
  key: string;
  title: string;
  text: string;
  values: PlaygroundValueSpec[];
  layout?: PlaygroundLayoutRef;
  tools?: PlaygroundTools;
  /** Side by side rather than one under the other. */
  row?: boolean;
  /** Every value on one stage, one playground, its code holding them all. */
  set?: boolean;
  /** A set's values one under the other (wide ones), their numbers beside them. */
  stack?: boolean;
  /** A set's values two to a row: one property across, another down. */
  pairs?: boolean;
  /** With pairs: four to a row, where a linear value takes two (a wavy circle beside its flat one). */
  quads?: boolean;
  /** One value: no number, no legend. */
  single?: boolean;
}

/** A page's playgrounds for one component. */
export interface PlaygroundPageSpec {
  component: string;
  groups: PlaygroundGroupSpec[];
  /** The page header's figure, as a playground (the owner, 2026-11-28). */
  hero?: PlaygroundValueSpec;
  /** At a glance's figure, as a playground. */
  glance?: PlaygroundValueSpec;
}

const CORNERS: readonly PlaygroundCorner[] = ['top-start', 'top-end', 'bottom-start', 'bottom-end'];
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

function checkLayout(ref: unknown, at: string, errors: string[]) {
  if (ref === undefined) return;
  const name = typeof ref === 'string' ? ref : isRecord(ref) ? ref.name : undefined;
  if (typeof name !== 'string' || !(name in LAYOUTS)) errors.push(`${at}.layout: ${JSON.stringify(name)} is not a layout (${Object.keys(LAYOUTS).join(', ')})`);
}

function checkTools(tools: unknown, at: string, errors: string[]) {
  if (tools === undefined) return;
  if (!isRecord(tools)) { errors.push(`${at}.tools: an object`); return; }
  for (const [kind, setting] of Object.entries(tools)) {
    if (!['open', 'code', 'mode', 'options'].includes(kind)) errors.push(`${at}.tools.${kind}: not a tool (open, code, mode, options)`);
    if (kind === 'options') {
      // On and off buttons, each { attribute, icon, label } (render.ts), an attribute once.
      if (!Array.isArray(setting) || !setting.length) { errors.push(`${at}.tools.options: a list of { attribute, icon, label }`); continue; }
      const seen = new Set<string>();
      setting.forEach((option, index) => {
        if (!isRecord(option) || typeof option.attribute !== 'string' || typeof option.icon !== 'string' || typeof option.label !== 'string') errors.push(`${at}.tools.options[${index}]: { attribute, icon, label }`);
        else if (seen.has(option.attribute)) errors.push(`${at}.tools.options[${index}]: ${option.attribute} twice`);
        else seen.add(option.attribute);
        if (isRecord(option) && option.at !== undefined && !CORNERS.includes(option.at as PlaygroundCorner)) errors.push(`${at}.tools.options[${index}].at: ${JSON.stringify(option.at)} is not a corner`);
      });
      continue;
    }
    const placed = isRecord(setting) ? setting.at : undefined;
    if (placed !== undefined && !CORNERS.includes(placed as PlaygroundCorner)) errors.push(`${at}.tools.${kind}.at: ${JSON.stringify(placed)} is not a corner`);
    if (kind === 'open' && setting !== undefined && typeof setting !== 'string' && !(isRecord(setting) && typeof setting.icon === 'string')) errors.push(`${at}.tools.open: an icon, or { icon, at }`);
    if (kind === 'open' && isRecord(setting) && setting.steps !== undefined) {
      const steps = setting.steps;
      if (!Array.isArray(steps) || steps.length < 2) errors.push(`${at}.tools.open.steps: two steps or more`);
      else steps.forEach((step, index) => {
        if (!isRecord(step) || typeof step.to !== 'string' || typeof step.icon !== 'string' || typeof step.label !== 'string') errors.push(`${at}.tools.open.steps[${index}]: { to, icon, label }`);
      });
    }
  }
}

/** The spec's errors, each with where it is; none when it is valid. */
export function validatePlaygroundPage(spec: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(spec)) return ['the spec: an object'];
  if (typeof spec.component !== 'string') errors.push('component: a string');
  if (!Array.isArray(spec.groups)) return [...errors, 'groups: a list'];
  spec.groups.forEach((group: unknown, g: number) => {
    const at = `groups[${g}]`;
    if (!isRecord(group)) { errors.push(`${at}: an object`); return; }
    for (const key of ['key', 'title', 'text'] as const) if (typeof group[key] !== 'string') errors.push(`${at}.${key}: a string`);
    checkLayout(group.layout, at, errors);
    checkTools(group.tools, at, errors);
    if (!Array.isArray(group.values) || !group.values.length) { errors.push(`${at}.values: a list of at least one value`); return; }
    const labels = new Set<string>();
    group.values.forEach((value: unknown, v: number) => {
      const vat = `${at}.values[${v}]`;
      checkValue(value, vat, errors, label => {
        if (labels.has(label)) errors.push(`${vat}.label: ${label} twice in the group`);
        else labels.add(label);
      });
    });
    if (group.set !== undefined && typeof group.set !== 'boolean') errors.push(`${at}.set: true or false`);
    if (group.single && group.values.length !== 1) errors.push(`${at}.single: one value only`);
  });
  for (const key of ['hero', 'glance'] as const) if (spec[key] !== undefined) checkValue(spec[key], key, errors);
  return errors;
}

/** A value's errors, its label first (`onLabel` checks it within its group). */
function checkValue(value: unknown, at: string, errors: string[], onLabel?: (label: string) => void) {
  if (!isRecord(value)) { errors.push(`${at}: an object`); return; }
  if (typeof value.label !== 'string') errors.push(`${at}.label: a string`);
  else onLabel?.(value.label);
  if (value.config !== undefined && !isRecord(value.config)) errors.push(`${at}.config: an object`);
  if (value.content !== undefined && !(isRecord(value.content) && typeof value.content.template === 'string')) errors.push(`${at}.content: { template, … }`);
  if (value.preview !== undefined && !(isRecord(value.preview) && isRecord(value.preview.set) && Object.keys(value.preview.set).length && typeof value.preview.because === 'string' && value.preview.because)) errors.push(`${at}.preview: { set: { option: value }, because: why }`);
  checkLayout(value.layout, at, errors);
  checkTools(value.tools, at, errors);
  if (value.background !== undefined && value.background !== 'dots' && value.background !== 'none') errors.push(`${at}.background: dots or none`);
}
