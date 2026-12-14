# material-addons

A form builder, a stepper, a colour picker, a layout schema and gesture recognition for [material](https://github.com/floor/material), the Material Design 3 component library. The TypeScript library requires Material as a peer. The framework adapters use optional peers.

- **Form.** Builds a set of fields from a layout and keeps their data: it reads and sets it, knows when it has changed, validates it and submits it.
- **Stepper.** An ordered list of steps over one panel at a time, with linear or free progression, a validation pipeline and compact displays.
- **Expansion panel.** A disclosure panel with a header button and a collapsible body, and an accordion that coordinates several of them.
- **Navigation tabs.** A bar of page links with a current-page indicator and native keyboard navigation.
- **Alert.** An inline status or severity callout with a leading icon, a headline and body copy, an optional action button and a cancellable dismiss.
- **Colour picker.** An HSV area, a hue slider, swatches, a hex field and an eyedropper; inline, as a dropdown or as a dialog.
- **Layout.** Builds a tree of elements and components from an array, and gives each named component back.
- **Gestures.** Tap, swipe, long press, pan, pinch and rotate, on touch and mouse.

The form and the colour picker have a page with live examples on [md3.io](https://md3.io/docs/components/form/).

## Install

<!-- install -->
```bash
npm install material-addons material
```

This package's peer range is `material` `^3.15.1`.
<!-- /install -->

Both packages are ESM only. The examples below import stylesheets, so they need a bundler that handles CSS imports, such as Vite.

## Form

The layout is an array of `[factory, name, options]`. A field named `info.<key>` is the data's `<key>`. Buttons named `submit` and `cancel` submit and reset the form; they are enabled once the user has changed a field.

<!-- example: run, shows "Save" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createForm } from 'material-addons';
import { createTextField, createSwitch, createButton } from 'material';

const form = createForm({
  layout: [
    [createTextField, 'info.name', { label: 'Name' }],
    [createTextField, 'info.email', { label: 'Email', type: 'email' }],
    [createSwitch, 'info.newsletter', { label: 'Newsletter' }],
    [createButton, 'cancel', { text: 'Cancel', variant: 'text' }],
    [createButton, 'submit', { text: 'Save', variant: 'filled' }],
  ],
  data: { name: 'Ada', email: 'ada@example.com', newsletter: true },
  onSubmit: async (data) => console.log('Saved', data),
  container: document.body,
});
```

Two calls set the data, and they differ in what the form makes of it:

| Call | Meaning | Afterwards |
|------|---------|------------|
| `form.setData(data, true)` | Load: the data is the new starting point | Not modified; the buttons are disabled |
| `form.setData(data)`, `form.setFieldValue(name, value)` | Change values, as an edit does | Modified while the data differs from its starting point; the buttons are enabled |

<!-- example: continues -->
```javascript
form.setData({ name: 'Grace', email: 'grace@example.com', newsletter: false }, true);
console.log(form.isModified()); // false: loaded

form.setData({ name: 'Grace H.' });
console.log(form.isModified()); // true: changed, so Save is enabled

const { valid, errors } = form.validate();
```

`isModified()` only reads the state. The form emits `state:change` when the state changes.

Options, methods and events: [md3.io/docs/components/form](https://md3.io/docs/components/form/).

## Stepper

A stepper is an ordered list of steps and one panel at a time. Each step has a value, a label and optional supporting text; its content is what the panel shows. A move validates the step it leaves, and a listener can veto it.

<!-- example: run, shows "Account details" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createStepper } from 'material-addons';

const stepper = createStepper({
  steps: [
    { value: 'account', label: 'Account details', supportingText: 'Name and email', content: 'Your name and email.' },
    { value: 'address', label: 'Shipping address', optional: true, content: 'Where it goes.' },
    { value: 'review', label: 'Review and submit', content: 'All set.' },
  ],
  linear: true,
});
document.body.append(stepper.element);
```

`next()` runs the leaving step's validation, marks it completed and shows the following panel. Going back never marks a step. With `linear: true` a forward jump needs every step before the target completed or optional; `validateOnForward` alone runs the validation on a free stepper.

A validator returns a boolean, an object with `valid` and `supportingText`, or a promise of either. Every form and standalone control in the panel is checked first, with `reportValidity()` unless the option is off. While a promise settles the step is busy and a second move is ignored.

| Call | Meaning |
|------|---------|
| `next()`, `prev()` | The neighbouring enabled step |
| `goTo(value)`, `setValue(value)` | The step with that value |
| `validate(value)` | Run the pipeline without moving |
| `reset()` | Clear completion, reset the panel forms, first step |
| `setStepState(value, patch)`, `completeStep(value)`, `setError(value, flag, text)` | Change a step's state |

Before a move the factory emits a cancellable `beforechange`. After it, `change` and, on the last step, `complete`.

Each callback named after an event takes its payload; the table lists them all.

| Event | When | Cancellable |
|-------|------|-------------|
| `beforechange` | Before the active step changes | Yes, `preventDefault()` |
| `change` | After it changed | No |
| `complete` | The last step is reached | No |
| `error` | A validation stage failed | No |
| `reset` | `reset()` ran | No |
| `orientationchange` | An auto layout switched | No |

### Compact displays

A stepper can show less of each step. `display` picks how much, and defaults to `labels`.

| Value | Shows |
|-------|-------|
| `labels` | Every step's label and indicator, as above |
| `count` | One line, "Step 2 of 4: Shipping address" |
| `dots` | Dots only; the headers stay clickable and keep their names |
| `progress` | A determinate progress bar and the same line as `count` |

`count` and `progress` replace the header list with a read-only status line, so the panel's action buttons move the user; `dots` keeps the headers interactive. The polite live region announces every change in all four modes.

### The element

`<m-stepper>` with one `<m-step>` per step is the same component as a custom element. Its children stay in the light DOM and become the panel's content through a slot, so a form inside a step is an ordinary form.

<!-- example: fragment -->
```html
<m-stepper linear value="account">
  <m-step value="account" label="Account details">
    <form><input required></form>
    <div slot="actions"><button data-stepper-next>Continue</button></div>
  </m-step>
  <m-step value="address" label="Shipping address" no-edit></m-step>
</m-stepper>
```

Import the shadow stylesheet first, then define the elements:

<!-- example: fragment -->
```javascript
import 'material-addons/elements/css/stepper';
import { defineStepper } from 'material-addons/elements';

defineStepper();
```

The element takes the factory's options as attributes:

| Attribute | Values |
|-----------|--------|
| `value` | A step's value; the live model |
| `orientation` | `horizontal`, `vertical` or `auto` |
| `auto-breakpoint` | A width in pixels, `600` by default |
| `linear` | Present for linear progression |
| `label-placement` | `end` or `bottom` |
| `header-placement` | `top` or `bottom` |
| `no-report-validity` | Present to skip `reportValidity()` |
| `optional-supporting-text` | The caption for optional steps |
| `aria-label` | The group label, `Progress` by default |
| `display` | `labels`, `count`, `dots` or `progress` |
| `disabled` | Present to disable the whole stepper |

A `<m-step>` declares one step:

| Attribute | Meaning |
|-----------|---------|
| `value` | The identifier `goTo()` and the model use |
| `label` | The step title |
| `supporting-text` | A hint under the label |
| `icon` | The indicator's glyph |
| `completed`, `error`, `optional`, `disabled` | The step's state |
| `no-edit` | Present to bar returning once completed |

### Framework adapters

Install the framework you use. The factory and custom element imports work without a framework dependency.

| Framework | Import | Components | Two-way state |
| --- | --- | --- | --- |
| React | `material-addons/react` | `Stepper`, `Step` | `value` and `onChange` |
| Vue | `material-addons/vue` | `MStepper`, `MStep` | `v-model` or `v-model:value` |
| Svelte 5 | `material-addons/svelte` | `Stepper`, `Step` | `bind:value` |
| Solid | `material-addons/solid` | `Stepper`, `Step` | `value` and `onChange` |

The adapters load the shadow styles and register both tags when mounted. They pass the same typed custom events as the elements. Call `preventDefault()` on the before-change event to veto navigation.

| Event API | Before change | Validation failed |
| --- | --- | --- |
| React and Solid callbacks | `onBeforechange` | `onValidationerror` |
| Vue listeners | `@beforechange` | `@validationerror` |
| Svelte callbacks | `onbeforechange` | `onvalidationerror` |

### Size

Measured as standalone minified ESM bundles, gzipped, with `material` external; the element's bundle also has the factory external. `scripts/stepper-size.mjs` prints the row.

| Artifact | Measured | Target |
|----------|----------|--------|
| `createStepper` | 7.1 KB | 2.2 KB |
| `<m-stepper>` and `<m-step>` | 1.5 KB | 0.7 KB |
| The compiled stylesheet | 1.7 KB | 1.4 KB |

The targets were estimates made before the implementation, and all three rows
exceed them; the row records what was measured, not what was hoped for.

Where the factory's bytes go, in source: the navigation, validation and
action handling is 21 KB and the renderer 13 KB; the rest is 15 KB between
them.

The renderer builds fifteen parts and their ARIA state. The navigation runs
the three validation stages and the completion rules.

The element is 10.7 KB of source for ten attributes and the declaration
class. The sheet is 8.6 KB minified for the token set, the layout blocks and the four
displays.

## Expansion panel

An expansion panel shows a header and hides or reveals a body below it. Several panels can sit in an accordion, which closes the open one when another opens unless `multiSelect` is set.

<!-- example: run, shows "Trip details" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createAccordion } from 'material-addons';

const accordion = createAccordion({
  panels: [
    { value: 'dates', label: 'Trip details', supportingText: 'May 12 to May 20', content: 'Start and end dates.' },
    { value: 'people', label: 'Travelers', content: '2 adults.', open: true },
  ],
});
document.body.append(accordion.element);
```

Opening and closing each run a cancellable before-event, then emit the state events and a change; the after-events follow the transition. The silent setter changes the state without them.

`lazy` defers a content function until the first open. `divider` draws a line above the body, and `error` paints the header in the error colour.

The accordion exposes its open values and can open or close them all. The arrow keys move focus between enabled headers, wrapping at the ends, with Home and End at the extremes.

### The elements

The children of a panel are its body. A child with a label, supporting-text or actions slot fills that part instead.

| `<m-expansion-panel>` attribute | Value |
|-----------|-------|
| `open` | Reflects the expanded state, as `<details>` does |
| `value` | The panel's identifier |
| `label`, `supporting-text` | The header's two lines |
| `variant`, `density`, `placement` | The same options as the factory |
| `no-toggle`, `divider`, `lazy`, `error`, `disabled` | Presence flags |
| `leading-icon`, `trailing-icon` | Markup for the header icons |
| `heading-level`, `aria-label` | The heading level and the button's name |

`<m-accordion>` coordinates its `<m-expansion-panel>` children where they stand:

| `<m-accordion>` attribute | Value |
|-----------|-------|
| `value` | The open panel's value, the live model |
| `multi-select` | Present to keep several panels open |
| `variant`, `density`, `placement` | Propagated to panels that set none |
| `separated`, `disabled` | Presence flags |

<!-- example: fragment -->
```html
<m-accordion value="dates">
  <m-expansion-panel value="dates" label="Trip details" supporting-text="May 12 to May 20">
    <p>Start and end dates.</p>
    <div slot="actions"><button data-action>Save</button></div>
  </m-expansion-panel>
  <m-expansion-panel value="people" label="Travelers"><p>2 adults.</p></m-expansion-panel>
</m-accordion>
```

### Size

Measured as standalone minified ESM bundles, gzipped, with `material` external; the element's bundle also has the factories external. `scripts/expansion-panel-size.mjs` prints the row.

| Artifact | Measured | Target |
|----------|----------|--------|
| `createExpansionPanel` and `createAccordion` | 5.2 KB | 1.4 KB |
| `<m-expansion-panel>` and `<m-accordion>` | 1.9 KB | 0.6 KB |
| The compiled stylesheet | 1.5 KB | 0.9 KB |

The targets were estimates made before the implementation and all three rows exceed them; the row records what was measured.

## Skeleton

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createSkeleton } from 'material-addons';

const skeleton = createSkeleton({ variant: 'text', lines: 3 });
document.body.append(skeleton.element);
```

A skeleton is a loading placeholder. Material Design 3 publishes no skeleton
component: the shape reads the transitions page's direction (a subtle sweep
from the reading-order origin toward the far corner) on tone-based surface
roles, and every number the library fixes is a `--mtrl-skeleton-*` token.

The shape is a `variant`: a text bar, the avatar circle, or a block. The
`size` axis is small, medium or large, and a circle uses the avatar boxes.
`lines` is the text bar count, the same option `ListItem` uses. The
`motion` is the wave sweep (the default) or a contained pulse.

The shape is always hidden from assistive technology; a standalone
skeleton's root carries `aria-busy` while it stands in, and `busy: false`
(the element's `no-busy`) leaves it off. No events, no focus, no disabled
state: a skeleton is not a control

### Layout placeholders

The second layer renders those shapes from the same schema the real layout
uses, then swaps the real components in without moving the layout classes.
The creator map decides each placeholder's box, so register what you render:
the placeholder holds exactly the box the real component will take.

<!-- example: fragment -->
```javascript
import { skeleton } from 'material-addons/layout';
import { registerSkeleton } from 'material-addons/components/skeleton';
import { createAvatar } from 'material-addons/components/avatar';

// the avatar stands in as its circle, at the avatar box
registerSkeleton(createAvatar, (options) => ({
  variant: 'circle', size: options.size ?? 'large',
}));

// a field stands in as a block the field's own box, width and height
registerSkeleton(createTextField, () => ({
  variant: 'rect', inlineSize: '280px', blockSize: '56px',
}));

const layout = skeleton([
  'div',
  { layout: { type: 'row', gap: '1rem' } },
  [createAvatar, 'avatar', { size: 'large' }],
  [createTextField, 'name', { label: 'Name' }],
]);

// when the data lands:
layout.reveal();
```

The stack, row or grid is real; only the component leaves stand in. Each
placeholder fills a host `div` that carries the layout classes the real
element would have taken, and `reveal()` replaces the placeholder inside
the same host. The region (the parent the layout was built into) carries
`aria-busy` until `reveal()`.

The page does not shift when the placeholder is sized like the real
content: an `inlineSize` or `blockSize` from the mapping, or a built-in
mapping measured to match. A placeholder sized differently lets the real
component take its own size at the cost of one reflow, never a permanent
clip.

A form forwards the same flag: `createForm({ layout, skeleton: true })`
renders its fields as placeholders and its own `reveal()` swaps them in.

### Element

<!-- example: fragment -->
```html
<m-skeleton variant="text" lines="3"></m-skeleton>
<m-skeleton variant="circle" size="large"></m-skeleton>
```

Every attribute is also a property, and `no-busy` opts out of the busy
flag. The element is client-only, and its three parts are styleable through
`::part()`. The framework adapters export it as `Skeleton` (React, Solid,
Svelte) and `MSkeleton` (Vue) with the same attributes as props.

### Size

Measured as standalone minified ESM bundles, gzipped, with `material`
external. `scripts/skeleton-size.mjs` prints the rows.

| Artifact | Measured | Target |
|----------|----------|--------|
| `createSkeleton` and the creator map | 1.1 KB | 1.2 KB |
| The compiled stylesheet | 0.8 KB | 0.8 KB |

The targets were the spec note's estimates; the row records what was
measured.

## Tree

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createTree } from 'material-addons/components/tree';

const tree = createTree({
  nodes: [
    { value: 'src', label: 'src', children: [
      { value: 'tree', label: 'tree.ts' },
    ] },
    { value: 'readme', label: 'README', supportingText: 'Notes' },
  ],
  selection: 'multiple',
  expanded: ['src'],
});

document.body.append(tree.element);
```

A tree is the lists guidelines' folder: list items containing other list
items expand and collapse in place. Material Design 3 publishes no tree
component, so the interaction model is the WAI-ARIA Tree View pattern and
every unpublished number — the indent, the inline padding — is a
`--mtrl-tree-*` token. Row heights follow the list overview: 56px for a
label, 72px with supporting text.

Selection is none by default, single through `value`, or multiple through
`values`. Multiple shows a check graphic and sets `aria-checked`. Arrow
keys move focus, Space toggles in multiple mode, Enter activates, and
type-ahead is on by default. Lazy parents load their children on first
expand.

The element is `<m-tree>` with item declarations in the light DOM;
`defineTree()` registers both tags.

Large trees opt in through the separate tree/virtual subpath of the package
entry, whose virtual factory renders the same row on `vlist`'s tree plugin,
which owns the window, flatten and partial-DOM ARIA. The default entry
never imports `vlist` — the package check asserts it.

### Size

Measured as standalone minified ESM bundles, gzipped, with `material`
(and for the virtual row, `vlist`) external. `scripts/tree-size.mjs`
prints the rows.

| Artifact | Measured | Target |
|----------|----------|--------|
| `createTree` | 3.5 KB | 2.2 KB |
| The virtual entry (vlist external) | 1.3 KB | 0.8 KB |
| The compiled stylesheet | 0.8 KB | 1.4 KB |

The targets were the spec note's estimates; the row records what was
measured.

## Table

Use a native table for ordinary datasets. Pass a visible `caption` or name the table with `ariaLabel`. The columns define the headings and how to render each value.

<!-- example: run, shows "Warehouse inventory" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createTable } from 'material-addons/components/table';

const table = createTable({
  caption: 'Warehouse inventory',
  columns: [
    { label: 'Location', rowHeader: true, cell: row => row.location },
    { label: 'Available', align: 'end', cell: row => row.available },
  ],
  rows: [
    { location: 'North warehouse', available: 24 },
    { location: 'West warehouse', available: 0 },
  ],
});

document.body.append(table);
```

A cell can return text, a number, a DOM node, or an empty value. Use `rowHeader` for the cells that label each row. Use `emptyText` to describe an empty dataset.

For a narrow layout, place the table in a container that allows horizontal scrolling. For selection, sorting, or virtualized rows, use the [Data grid](#data-grid).

## Data grid

Each column has a `key` for the field it reads and a `label` for its header. Give every row a unique string `id` so the grid can keep the same rows selected when the order changes.

<!-- example: run, shows "Maya Chen" -->
```javascript
import 'material/styles';
import 'vlist/styles';
import 'vlist/styles/table';
import 'material-addons/styles';
import 'material/elements/css/checkbox';
import { defineCheckbox } from 'material/elements';
import { createDataGrid } from 'material-addons/components/data-grid';

defineCheckbox();

const grid = createDataGrid({
  ariaLabel: 'Team scores',
  columns: [
    { key: 'name', label: 'Name', width: 220, sortable: true },
    { key: 'score', label: 'Score', width: 100, align: 'end', sortable: true },
  ],
  items: [
    { id: 'maya', name: 'Maya Chen', score: 82 },
    { id: 'eli', name: 'Eli Brooks', score: 94 },
    { id: 'nora', name: 'Nora Patel', score: 77 },
  ],
  selection: 'multiple',
  values: ['maya'],
});

grid.element.style.height = '240px';
document.body.append(grid.element);
grid.setSort('score', 'desc');
```

Give the grid a height for its scrollable rows. The row checkboxes select by ID, and the header checkbox toggles all rows. Read the selected IDs with `grid.getValues()`.

Activate a sortable header to cycle through ascending, descending, and the original row order. The grid compares numbers numerically and other values as text.

## Colour picker

<!-- example: run, shows "#6750a4" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createColorPicker } from 'material-addons';

const picker = createColorPicker({
  value: '#6750a4',
  swatches: ['#6750a4', '#625b71', '#7d5260', '#b3261e'],
});

const chosen = document.createElement('p');
chosen.textContent = picker.getValue();
picker.on('change', (color) => { chosen.textContent = String(color); });

document.body.append(picker.element, chosen);
```

Variants, sizes, opacity and the eyedropper: [md3.io/docs/components/colorpicker](https://md3.io/docs/components/colorpicker/).

The colour conversions the picker uses are exported too:

<!-- example: run, shows "#ff0080" -->
```javascript
import { hsvToRgb, rgbToHsv, rgbToHex, hexToRgb, normalizeHex, getContrastColor } from 'material-addons';

const results = [
  hsvToRgb(330, 100, 100),      // { r: 255, g: 0, b: 128 }
  rgbToHsv(255, 0, 128),        // { h: 330, s: 100, v: 100 }
  rgbToHex(255, 0, 128),        // '#ff0080'
  hexToRgb('#ff0080'),          // { r: 255, g: 0, b: 128 }
  normalizeHex('f00'),          // '#ff0000'
  getContrastColor('#ffffff'),  // '#000000'
];

document.body.append(...results.map((result) => {
  const line = document.createElement('p');
  line.textContent = typeof result === 'string' ? result : JSON.stringify(result);
  return line;
}));
```

## Avatar

Use an image, a monogram, or an icon. The small, medium, and large sizes draw a 24, 30, or 40 px shape. A button or link has a target of at least 48 × 48 px. `supportingText` describes the avatar, and `ariaLabel` overrides its accessible name. Set `decorative` when the surrounding content already names it.

<!-- example: run, shows "Ada Lovelace" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createAvatar } from 'material-addons/components/avatar';

const avatar = createAvatar({
  variant: 'text',
  text: 'AL',
  label: 'Ada Lovelace',
  supportingText: 'Editor',
  badge: { variant: 'large', label: 3 },
});
document.body.append(avatar.element);
```

Pass trusted markup or an element as factory `content`. For `<m-avatar>`, place image or icon markup in the default slot and import the avatar's shadow styles before calling `defineAvatar()`.

<!-- example: fragment -->
```html
<m-avatar variant="text" text="AL" label="Ada Lovelace" supporting-text="Editor"></m-avatar>
```

<!-- example: fragment -->
```javascript
import 'material-addons/elements/css/avatar';
import { defineAvatar } from 'material-addons/elements/avatar';

defineAvatar();
```

Set `href` for a link. In the factory, pass `onClick` for a native button. On the element, register a direct `click` listener after `defineAvatar()` to make it a button. A disabled avatar blocks activation. The badge uses Material's badge; `placement` uses logical corners and follows writing direction.

| Framework | Import | Component | Click handler |
| --- | --- | --- | --- |
| React | `material-addons/react` | `Avatar` | `onClick` |
| Vue | `material-addons/vue` | `MAvatar` | `@click` |
| Svelte 5 | `material-addons/svelte` | `Avatar` | `onclick` |
| Solid | `material-addons/solid` | `Avatar` | `onClick` |

The adapters register the client element and shadow styles. Each framework entry exports `AvatarElementEventMap`. Click handlers receive a native `MouseEvent`.

### Size

Production CI measures each artifact separately at gzip level 9. Material dependencies and framework runtimes are external.

| Artifact | Gzip | Spec estimate |
| --- | ---: | ---: |
| Factory | 2,592 B | 1,200 B |
| Client element | 1,141 B | 500 B |
| Compiled stylesheet | 1,244 B | 800 B |
| Combined | 4,977 B | 2,500 B |

## Paginator

One page of a set: a rows-per-page select, the live range, and first, previous, next and last. Material Design 3 publishes no paginator; the row geometry and the 25-row page follow the MD2 data-table behavior, on the shipped system roles. `page` is the model, 1-based and clamped to the page count.

<!-- example: run, shows "26–50 of 100" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createPaginator } from 'material-addons/components/paginator';

const paginator = createPaginator({ page: 2, pageSize: 25, total: 100 });
document.body.append(paginator.element);

const status = document.createElement('p');
status.textContent = paginator.range.textContent;
paginator.on('change', (event) => { status.textContent = `${event.page} / ${event.pageSize}`; });
document.body.append(status);
```

`goTo(page)` is the guarded move. It emits `beforechange`, and only then `change`. `setPage` and `setPageSize` are silent and clamp. So is `setTotal`. `numbered` adds page buttons between previous and next. The page list keeps `siblingCount` around the current page and `boundaryCount` at the ends. `ends: false` drops first and last, as `no-ends` does on the element.

<!-- example: fragment -->
```html
<m-paginator page="2" page-size="25" total="100" numbered></m-paginator>
```

<!-- example: fragment -->
```javascript
import 'material-addons/elements/css/paginator';
import { definePaginator } from 'material-addons/elements/paginator';

definePaginator();
```

The element dispatches one cancelable change. Its detail is `{ page, pageSize }`, raised from the factory's beforechange. Calling `preventDefault()` leaves the page where it was. `pageSizes` is a property. The data grid composes this contract.

| Framework | Import | Component | Event |
| --- | --- | --- | --- |
| React | `material-addons/react` | `Paginator` | `onChange` |
| Vue | `material-addons/vue` | `MPaginator` | `@change` |
| Svelte 5 | `material-addons/svelte` | `Paginator` | `onchange` |
| Solid | `material-addons/solid` | `Paginator` | `onChange` |

### Size

Measured as standalone minified ESM bundles, gzipped, with `material` external; the element's bundle also has the factory external. `scripts/paginator-size.mjs` prints the row.

| Artifact | Gzip | Spec estimate |
| --- | ---: | ---: |
| Factory | 3,426 B | 1,600 B |
| Client element | 914 B | 700 B |
| Compiled stylesheet | 1,072 B | 900 B |
| Combined | 5,412 B | 3,200 B |

## Breadcrumb

A trail of ancestor pages with the current one last. Material Design 3 publishes no breadcrumb; the landmark, the ordered list and `aria-current="page"` follow the WAI-ARIA pattern. The current item is the last item in the trail, and `value` is its stable id.

<!-- example: run, shows "Chair" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createBreadcrumb } from 'material-addons/components/breadcrumb';

const trail = createBreadcrumb({
  items: [
    { value: 'home', label: 'Home', href: '#home' },
    { value: 'rooms', label: 'Rooms', href: '#rooms' },
    { value: 'chair', label: 'Chair' },
  ],
});
document.body.append(trail.element);

trail.on('change', (event) => {
  document.title = String(event.value);
});
```

An ancestor with `href` is a link and one without it is a button. `goTo(value)` emits `beforechange`, and a cancelled event leaves the trail unchanged; the component never rewrites the items, the caller sets the new trail with `setItems`. `setValue` and `setItems` are silent.

When the row overflows, the middle items collapse into material's menu behind an overflow button, so the popup sits in the top layer, and the first item and the current page stay visible. `collapse: false` skips that and lets the row scroll, as `no-collapse` does on the element.

<!-- example: fragment -->
```html
<m-breadcrumb>
  <m-breadcrumb-item value="home" href="/">Home</m-breadcrumb-item>
  <m-breadcrumb-item value="chair">Chair</m-breadcrumb-item>
</m-breadcrumb>
```

<!-- example: fragment -->
```javascript
import 'material-addons/elements/css/breadcrumb';
import { defineBreadcrumb } from 'material-addons/elements/breadcrumb';

defineBreadcrumb();
```

The element reads its item children and rebuilds the trail when they change. The last child is current and its `href` is ignored. The element dispatches two events. The first is `beforechange` and it is cancelable. Its detail carries `previousValue` and `value`. The second is `change` and it follows the commit.

| Framework | Import | Component | Events |
| --- | --- | --- | --- |
| React | `material-addons/react` | `Breadcrumb` | `onBeforechange`, `onChange` |
| Vue | `material-addons/vue` | `MBreadcrumb` | `@beforechange`, `@change` |
| Svelte 5 | `material-addons/svelte` | `Breadcrumb` | `onbeforechange`, `onchange` |
| Solid | `material-addons/solid` | `Breadcrumb` | `onBeforechange`, `onChange` |

### Size

Measured as standalone minified ESM bundles, gzipped, with `material` external; the element's bundle also has the factory external. `scripts/breadcrumb-size.mjs` prints the row.

| Artifact | Gzip | Spec estimate |
| --- | ---: | ---: |
| Factory | 2,809 B | 1,800 B |
| Client elements | 1,310 B | 800 B |
| Compiled stylesheet | 933 B | 900 B |
| Combined | 5,052 B | 3,500 B |

## Alert

An inline callout for status notices, warnings and validation summaries. The four severities are info, success, warning and error: the first two use `role="status"` and the last two use `role="alert"`. The visual variants are tonal, outlined and filled.

<!-- example: run, shows "Update available" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createAlert } from 'material-addons/components/alert';

const alert = createAlert({
  severity: 'info',
  variant: 'tonal',
  label: 'Update available',
  supportingText: 'Restart to apply the new release.',
  action: 'Restart',
  dismissible: true,
});
document.body.append(alert.element);
```

Clicking the action button emits `action`. Clicking the close button or calling `dismiss()` runs a cancellable `beforedismiss` before hiding the callout; it then emits `dismiss`, and `show()` reveals the callout again. Set `noIcon: true` to omit the severity icon.

<!-- example: fragment -->
```html
<m-alert severity="error" variant="outlined" label="Submission failed" dismissible>
  Please check the highlighted fields before continuing.
</m-alert>
```

<!-- example: fragment -->
```javascript
import 'material-addons/elements/css/alert';
import { defineAlert } from 'material-addons/elements/alert';

defineAlert();
```

| Framework | Import | Component | Events |
| --- | --- | --- | --- |
| React | `material-addons/react` | `Alert` | `onAction`, `onBeforedismiss`, `onDismiss` |
| Vue | `material-addons/vue` | `MAlert` | `@action`, `@beforedismiss`, `@dismiss` |
| Svelte 5 | `material-addons/svelte` | `Alert` | `onaction`, `onbeforedismiss`, `ondismiss` |
| Solid | `material-addons/solid` | `Alert` | `onAction`, `onBeforedismiss`, `onDismiss` |

The adapters register `<m-alert>` and its shadow styles on the client. Each entry exports `AlertElementEventMap`.

### Size

Measured as standalone minified ESM bundles, gzipped, with `material` external; the element bundle keeps the factory external. `scripts/alert-size.mjs` prints the rows.

| Artifact | Measured | Target |
| --- | --- | --- |
| `createAlert` | 3.6 KB | 1.8 KB |
| `<m-alert>` | 1.1 KB | 0.9 KB |
| The compiled stylesheet | 1.5 KB | 1.1 KB |

## Rating

A rating shows a score as stars. Half steps follow the writing direction. The control is a radio group, or a read-only image.

<!-- example: run, shows "Quality" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createRating } from 'material-addons/components/rating';

const rating = createRating({ label: 'Quality', value: 4, max: 5 });
document.body.append(rating.element);
```

`value` is the score, from 0 up to `max`. Set `half` for steps of one half. A second click on the current value clears it, unless `noClear` or `required` is set.

Pass `readOnly` for an image of the score, including a fraction such as 3.7. `disabled` blocks input. `name` submits the score, and `required` makes an empty score invalid.

<!-- example: fragment -->
```html
<m-rating name="score" value="3.5" half label="Quality" show-value></m-rating>
```

<!-- example: fragment -->
```javascript
import 'material-addons/elements/css/rating';
import { defineRating } from 'material-addons/elements/rating';

defineRating();
```

| Framework | Import | Component | Binding |
| --- | --- | --- | --- |
| React | `material-addons/react` | `Rating` | `value` and `onChange` |
| Vue | `material-addons/vue` | `MRating` | `v-model` |
| Svelte 5 | `material-addons/svelte` | `Rating` | `bind:value` |
| Solid | `material-addons/solid` | `Rating` | `value` and `onChange` |

The adapters register the client element and its shadow styles. Each entry exports `RatingElementEventMap`. `change` carries the score, and `hover` carries the preview.

### Size

`scripts/rating-size.mjs` prints the measured row. These are the targets that script prints against. The per-component ceiling is 5.0 KB.

| Artifact | Gzip target |
| --- | ---: |
| Factory | 2.2 KB |
| Client element | 1.0 KB |
| Compiled stylesheet | 1.0 KB |
| Combined | 4.2 KB |

## Navigation tabs

Use navigation tabs to link related pages. The current link has `aria-current="page"` and a pill based on the [Material 3 navigation drawer](https://m3.material.io/components/navigation-drawer/specs). Tab moves through the links in document order.

On the server, use `renderNavigationTabs(label, tabs)` to generate the navigation landmark and links. Each tab has an `href` and a `label`. Use `current` to mark the current page. The optional `icon` field accepts trusted, decorative SVG markup.

<!-- example: run, shows "Overview" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createNavigationTabs, renderNavigationTabs } from 'material-addons/components/navigation-tabs';

document.body.insertAdjacentHTML('beforeend', renderNavigationTabs('Button documentation', [
  { href: '/components/button/', label: 'Overview', current: true },
  { href: '/components/button/develop/', label: 'Develop' },
]));
const tabs = createNavigationTabs({ element: document.querySelector('.mtrl-navigation-tabs') });
```

In a server-rendered page, the browser only needs the `createNavigationTabs` call. It keeps the original links and adds Material's ripple. Pass `ripple: false` to turn it off. For client-side routing, call `tabs.setCurrent(href)` after navigation.

The method matches the authored address and emits `change` with `{ href }` when the current page changes. Use `getCurrent()` to read it and `setCurrent(null)` to clear it. `destroy()` removes the ripple and event subscriptions and leaves the links in place.

Pass `{ sticky: true }` as the third render argument or the factory option to stick the bar. Use `--mtrl-navigation-tabs-sticky-offset` to set its distance from the top of the scroll container.

### The element and framework adapters

Import the shadow styles and define `<m-navigation-tabs>` once. Mark the current link with `aria-current="page"`, or set the host's `current` attribute to that link's address. The optional attributes `sticky` and `no-ripple` control positioning and the press ripple.

<!-- example: fragment -->
```javascript
import 'material-addons/elements/css/navigation-tabs';
import { defineNavigationTabs } from 'material-addons/elements/navigation-tabs';

defineNavigationTabs();
```

<!-- example: fragment -->
```html
<m-navigation-tabs aria-label="Button documentation" current="/components/button/">
  <a href="/components/button/">Overview</a>
  <a href="/components/button/develop/">Develop</a>
</m-navigation-tabs>
```

The React, Solid, and Svelte entries export `NavigationTabs`. The Vue entry exports `MNavigationTabs`. Give them an `ariaLabel`, an optional `current` href, and the links as children.

## Charts

The shared chart core is the base the chart components will assemble. It supplies theme-derived series styling, inline SVG rendering with responsive scales, the accessible text alternative and point navigation, so a first chart import pays this cost once.

Series ids take colour slots in first-seen order: primary, secondary and tertiary, then the same order again with a distinguishable dash, marker shape or hatch. Bind each series to its marks, legend sample and table column so the three never disagree.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createSeriesStyles, createLegend } from 'material-addons/charts';

const series = [{ id: 'north', label: 'North' }, { id: 'south', label: 'South' }];
const label = Object.fromEntries(series.map((item) => [item.id, item.label]));
const styles = createSeriesStyles(series);
const legend = createLegend(styles, { label: (style) => label[style.id] ?? style.id });

document.querySelector('#chart').append(legend.element);
```

The core provides band, linear and time scales for position and a radial scale for pie, gauge and radar geometry, an inline SVG plot surface that follows its container, a native data table, a polite live status, a point explorer on a single tab stop, and a contrast guard that adds a definition stroke when a role colour misses 3:1 against the plot surface.

## Bar chart

`createBarChart` draws grouped or stacked columns, or horizontal bars, over a category axis. Every series keeps its colour slot and its dash, marker or hatch for the chart's lifetime, so a repeated role still reads as a different series. The chart carries a native data table, one polite live status and keyboard navigation, and each bar reports a stable point id.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createBarChart } from 'material-addons/components/bar-chart';

const chart = createBarChart({
  data: {
    categories: ['q1', 'q2'],
    series: [
      { id: 'north', label: 'North', points: [
        { id: 'q1:north', category: 'q1', value: 12 },
        { id: 'q2:north', category: 'q2', value: 18 },
      ] },
      { id: 'south', label: 'South', points: [
        { id: 'q1:south', category: 'q1', value: 9 },
        { id: 'q2:south', category: 'q2', value: 14 },
      ] },
    ],
  },
  options: { title: 'Revenue', unit: 'M', stacked: false },
});

chart.on('pointfocus', (point) => console.log(point.id, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active point by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-bar-chart>` element takes the data and options as properties, and these display settings as attributes: orientation, stacked, title, summary, unit, category-axis-label, value-axis-label, height, aria-label, no-legend and no-table. It emits `pointfocus` and `pointactivate` with the point detail.

<!-- example: fragment -->
```html
<m-bar-chart id="chart" title="Revenue" unit="M"></m-bar-chart>
<script type="module">
  import 'material/styles';
  import 'material-addons/elements/css/bar-chart';
  import { defineBarChart } from 'material-addons/elements/bar-chart';
  defineBarChart();
  document.querySelector('#chart').data = data;
</script>
```

## Line and area chart

`createLineChart` draws one or more series as lines or filled areas over a category, numeric or time x axis. Each series keeps its colour slot and its dash (lines) or hatch (areas). A null measurement breaks the line instead of connecting across the gap. The chart offers a native data table, one polite live status and keyboard navigation.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createLineChart } from 'material-addons/components/line-chart';

const chart = createLineChart({
  data: {
    series: [
      { id: 'north', label: 'North', points: [
        { id: 'q1:north', x: 'q1', y: 12, label: 'Q1 2026' },
        { id: 'q2:north', x: 'q2', y: null, label: 'Q2 2026' },
        { id: 'q3:north', x: 'q3', y: 27, label: 'Q3 2026' },
      ] },
      { id: 'south', label: 'South', points: [
        { id: 'q1:south', x: 'q1', y: 9, label: 'Q1 2026' },
        { id: 'q2:south', x: 'q2', y: 14, label: 'Q2 2026' },
        { id: 'q3:south', x: 'q3', y: 21, label: 'Q3 2026' },
      ] },
    ],
  },
  options: { title: 'Revenue', unit: 'M', area: true, xAxisLabel: 'Quarter' },
});

chart.on('pointfocus', (point) => console.log(point.id, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active point by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-line-chart>` element takes the data and options as properties, and these display settings as attributes: area, x-scale, title, summary, unit, x-axis-label, value-axis-label, height, aria-label, no-legend and no-table. It emits `pointfocus` and `pointactivate` with the point detail.

<!-- example: fragment -->
```html
<m-line-chart id="chart" title="Revenue" unit="M" area></m-line-chart>
<script type="module">
  import 'material/styles';
  import 'material-addons/elements/css/line-chart';
  import { defineLineChart } from 'material-addons/elements/line-chart';
  defineLineChart();
  document.querySelector('#chart').data = data;
</script>
```

## Pie and doughnut chart

`createPieChart` draws labelled nonnegative slices in one radial chart. Each slice keeps its colour slot and its hatch, so a repeated role still reads as a different slice. The doughnut option opens a hole in the middle of the same chart. The chart offers a native data table, one polite live status and keyboard navigation.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createPieChart } from 'material-addons/components/pie-chart';

const chart = createPieChart({
  data: {
    slices: [
      { id: 'north', label: 'North', value: 42 },
      { id: 'south', label: 'South', value: 27 },
      { id: 'east', label: 'East', value: 19 },
      { id: 'west', label: 'West', value: 12 },
    ],
  },
  options: { title: 'Revenue share', unit: 'M', doughnut: true },
});

chart.on('pointfocus', (point) => console.log(point.id, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active slice by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-pie-chart>` element takes the data and options as properties, and these display settings as attributes: doughnut, inner-radius, title, summary, unit, height, aria-label, no-legend and no-table. It emits `pointfocus` and `pointactivate` with the slice detail.

## Sparkline

`createSparkline` draws one compact series as a line or a filled area, without axes, so it fits inline in a table cell or beside a number. Points keep a stable id, a null measurement breaks the line, and flat or zero data still renders a visible line. The chart offers a native data table, one polite live status and keyboard navigation.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createSparkline } from 'material-addons/components/sparkline';

const chart = createSparkline({
  data: {
    points: [
      { id: 'jan', value: 4 },
      { id: 'feb', value: 9 },
      { id: 'mar', value: null },
      { id: 'apr', value: 12 },
    ],
  },
  options: { unit: 'M', area: true, ariaLabel: 'Revenue trend' },
});

chart.on('pointfocus', (point) => console.log(point.id, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active point by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-sparkline>` element takes the data and options as properties, and these display settings as attributes: area, title, summary, unit, height, aria-label, include-zero and no-table. It emits `pointfocus` and `pointactivate` with the point detail.

## Gauge

`createGauge` draws one reading on an explicit bounds scale: a value arc over a track, with the value, unit, range and any thresholds printed as visible text. The value uses the primary role and the track a surface-container role, both resolved from the inherited theme, and the reading is clamped to the bounds. The chart is not interactive, so updates emit nothing.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createGauge } from 'material-addons/components/gauge';

const chart = createGauge({
  data: { value: 42 },
  options: {
    min: 0,
    max: 100,
    unit: 'kg',
    title: 'Storage used',
    thresholds: [60, 80],
  },
});

document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces the reading and patches supplied options; `destroy` releases the observer and owned nodes.

The `<m-gauge>` element takes the data and options as properties, and these display settings as attributes: value, min, max, unit, title, summary, height, aria-label and thresholds (comma-separated). It is not interactive and emits no events.

## Scatter chart

`createScatterChart` plots numeric x/y points on shared linear scales. Each series keeps its colour slot and its marker shape for the chart's lifetime, so a repeated role still reads as a different series. A missing measurement is left out of the plot, and the chart carries a native data table, one polite live status and keyboard navigation.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createScatterChart } from 'material-addons/components/scatter-chart';

const chart = createScatterChart({
  data: {
    series: [
      { id: 'north', label: 'North', points: [
        { id: 'n1', x: 1, y: 12 },
        { id: 'n2', x: 2, y: 18 },
        { id: 'n3', x: 3, y: null },
      ] },
      { id: 'south', label: 'South', points: [
        { id: 's1', x: 1, y: 9 },
        { id: 's2', x: 2, y: 14 },
        { id: 's3', x: 3, y: 21 },
      ] },
    ],
  },
  options: { title: 'Revenue by distance', unit: 'M', xAxisLabel: 'Distance', valueAxisLabel: 'Revenue' },
});

chart.on('pointfocus', (point) => console.log(point.id, point.x, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active point by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-scatter-chart>` element takes the data and options as properties, and these display settings as attributes: title, summary, unit, x-axis-label, value-axis-label, height, aria-label, no-legend and no-table. It emits `pointfocus` and `pointactivate` with the point detail.

## Radar chart

`createRadarChart` draws series values keyed by dimension as filled stars on one radial scale, with rings and dimension labels. Each series keeps its colour slot and its hatch for the chart's lifetime. A missing measurement breaks the series outline, explicit radial bounds are supported, and the chart carries a native data table, one polite live status and keyboard navigation.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createRadarChart } from 'material-addons/components/radar-chart';

const chart = createRadarChart({
  data: {
    dimensions: ['speed', 'range', 'comfort', 'cost', 'safety'],
    series: [
      { id: 'north', label: 'North', values: { speed: 4, range: 3, comfort: 5, cost: 2, safety: 4 } },
      { id: 'south', label: 'South', values: { speed: 3, range: 5, comfort: 4, cost: 3, safety: 5 } },
    ],
  },
  options: { title: 'Service comparison', min: 0, max: 5, unit: 'points' },
});

chart.on('pointfocus', (point) => console.log(point.id, point.dimension, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active vertex by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-radar-chart>` element takes the data and options as properties, and these display settings as attributes: title, summary, unit, height, aria-label, no-legend and no-table. It emits `pointfocus` and `pointactivate` with the vertex detail.

## Meter

`createMeter` shows one static measured reading in a known range. Use it for a value that sits at a point on a scale, such as storage used or a quality score, and use the core progress indicators when the value reports task completion. The control is a native `<meter>` element, so the platform carries the meter semantics and the low/high/optimum bands, and the value, range and optional unit are printed beside it.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createMeter } from 'material-addons/components/meter';

const meter = createMeter({
  data: { value: 42 },
  options: {
    min: 0,
    max: 100,
    low: 20,
    high: 80,
    optimum: 90,
    unit: 'GB',
    title: 'Storage used',
    ariaLabel: 'Storage used',
  },
});

document.querySelector('#meter').append(meter.element);
```

`update({ data, options })` replaces the reading and patches supplied options; `destroy` empties the figure. A degenerate range falls back to 0–100, an out-of-range reading is clamped, and thresholds are clamped into the range.

The `<m-meter>` element takes the data and options as properties, and these display settings as attributes: value, min, max, low, high, optimum, unit, title, summary and aria-label. It is static and emits no events.

## Timeline

`createTimeline` renders a read-only chronological list of events. Each event has a stable id and a date, and the list uses native ordered-list and `<time>` elements so the order and machine-readable dates reach assistive technology. Dates are formatted with the caller's locale, and the content is supplied by the caller as text or a DOM node.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createTimeline } from 'material-addons/components/timeline';

const timeline = createTimeline({
  data: {
    events: [
      { id: 'created', date: '2026-03-02T09:30:00Z', content: 'Order created' },
      { id: 'packed', date: '2026-03-02T14:10:00Z', content: 'Order packed' },
      { id: 'shipped', date: '2026-03-03T08:05:00Z', content: 'Order shipped' },
    ],
  },
  options: {
    title: 'Order history',
    locale: 'en-GB',
    dateTimeFormat: { dateStyle: 'medium', timeStyle: 'short' },
  },
});

document.querySelector('#timeline').append(timeline.element);
```

`update({ data, options })` replaces the events and patches supplied options; `destroy` empties the figure. Events without a valid date are dropped, equal timestamps keep their input order, and `order: 'descending'` reverses the chronology.

The `<m-timeline>` element takes the data and options as properties, and these display settings as attributes: title, summary, locale, order and aria-label. It is read-only and emits no events.

## Image list

`createImageList` renders a labelled gallery of images. Each item carries its own alternative text and can add a caption and a link. The gallery is a native unordered list of figures in a responsive CSS grid, so it reflows from several columns to one without script; linked images are native anchors, and images load with the browser's standard `<img>` loading.

Material Design 3 has no dedicated Image list component, so this gallery makes no component-level conformance claim. It is an original composition that follows the general M3 guidance for colour, shape and type: surface-container-low cards, the medium corner, and title-small and body-small type.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createImageList } from 'material-addons/components/image-list';

const gallery = createImageList({
  data: {
    items: [
      { id: 'harbour', src: '/photos/harbour.jpg', alt: 'Boats in the harbour at dawn', caption: 'Harbour', href: '/photos/harbour' },
      { id: 'hills', src: '/photos/hills.jpg', alt: 'Rolling green hills', caption: 'Hills' },
    ],
  },
  options: { title: 'Walk photos', summary: 'Pictures from the harbour walk', ariaLabel: 'Walk photos' },
});

document.querySelector('#gallery').append(gallery.element);
```

`update({ data, options })` replaces the items and patches the title, summary and accessible name without emitting interaction events; a focused link keeps its focus when its item survives. `destroy` empties the gallery.

The `<m-image-list>` element takes the data and options as properties, and these display settings as attributes: title, summary and aria-label. It emits no events.

## Context menu

Attach a context menu to a focusable element. Secondary-click and touch hold open it at the pointer. The Context Menu key and Shift+F10 open it beside the focused element. Touch movement, scrolling, or cancellation stops a pending hold. Editable controls keep their native menus.

<!-- example: run, shows "File actions" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createContextMenu } from 'material-addons/components/context-menu';

const file = document.createElement('p');
file.textContent = 'Project notes';
file.tabIndex = 0;
const actions = document.createElement('button');
actions.textContent = 'File actions';
const result = document.createElement('output');
document.body.append(file, actions, result);

const menu = createContextMenu({
  trigger: file,
  ariaLabel: 'File actions',
  items: [
    { id: 'preview', text: 'Preview' },
    { id: 'rename', text: 'Rename' },
  ],
  onSelect: id => { result.textContent = `Selected ${id}`; },
});
actions.addEventListener('click', () => menu.open());
menu.open();
```

Arrow keys move through actions, and Escape closes the menu and restores focus. Tab and Shift+Tab continue from the control that opened it. A visible button gives users another way to reach the same actions. Call `menu.destroy()` when removing the trigger.

## Field wrapper

Wrap an existing form control with a visible label, a description, and optional error text. Pass a native input, select, or textarea. You can also pass a Material text field that exposes its element and native input.

<!-- example: run, shows "Workspace name" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createFieldWrapper } from 'material-addons/components/field-wrapper';

const form = document.createElement('form');
const input = document.createElement('input');
input.name = 'workspace';
input.required = true;

const field = createFieldWrapper({
  control: input,
  label: 'Workspace name',
  description: 'This name is visible to your teammates.',
});

form.append(field.element);
document.body.append(form);
```

The wrapper uses the control's existing ID when present. It adds its messages to the control's accessible description and preserves other description references. Use `setDescription()` and `setError()` to update or clear the text.

The error text marks the control as invalid for assistive technology. Use the control's native constraints for form validation. Call `destroy()` to remove the wrapper and its associations while keeping the control.

## OTP field

Use a verification-code field to collect a fixed number of ASCII digits. Set `length` from 1 to 12, or use the default of 6. The code is a string, so it keeps any leading zeros.

<!-- example: run, shows "Verification code" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createOtpField } from 'material-addons/components/otp-field';

const form = document.createElement('form');
const code = createOtpField({
  label: 'Verification code',
  name: 'code',
  length: 6,
  required: true,
});

form.append(code.element);
document.body.append(form);
```

The segments frame a single text input with native selection, keyboard editing and paste. The input requests a numeric keyboard and exposes the one-time-code autocomplete hint to supporting browsers.

A nonempty draft must contain exactly the configured number of digits to pass form validation. Invalid or overlong text stays visible so the user can correct it. An empty field is valid unless required.

`getValue()` returns the draft. `setValue()` updates it without dispatching events. Listen for native input and change events on the input. Its disabled and read-only states follow browser behavior, and form reset restores the initial value.

## Fieldset

Group related controls under a visible legend. Add a description when the group needs supporting text. Append the fieldset to the form that owns the controls.

<!-- example: run, shows "Delivery preferences" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createFieldset } from 'material-addons/components/fieldset';

const form = document.createElement('form');
const city = document.createElement('input');
city.name = 'city';
const label = document.createElement('label');
label.append('City ', city);

const group = createFieldset({
  legend: 'Delivery preferences',
  description: 'Used to prepare your delivery.',
  children: [label],
});

form.append(group.element);
document.body.append(form);
```

Set `group.element.disabled` to disable or re-enable the group. The browser handles inheritance for nested groups and retains each child's own disabled state. Submission and reset use normal form behavior.

Call `destroy()` to remove the fieldset, legend, and description. If the fieldset is mounted, its controls move into the same position in the parent. If it has no parent, its controls are released as detached nodes.

## Menubar

Use a menubar to group desktop commands under labeled menus. The bar has one Tab stop. Use the horizontal arrows, Home, and End to move between triggers.

<!-- example: run, shows "File" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createMenubar } from 'material-addons/components/menubar';

const result = document.createElement('output');
const commands = createMenubar({
  label: 'Editor commands',
  groups: [
    { id: 'file', label: 'File', items: [{ id: 'export', text: 'Export' }] },
    { id: 'edit', label: 'Edit', items: [{ id: 'undo', text: 'Undo' }] },
  ],
  onSelect: (group, item) => { result.textContent = `${group}: ${item}`; },
});

document.body.append(commands.element, result);
```

Open a menu with Down, Up, Enter, or Space. Up opens at the last available command. Horizontal arrows switch open menus, and the direction follows the bar's text direction. Escape returns focus to the trigger. Tab and Shift+Tab close the menu and continue from the bar.

A disabled trigger or command accepts focus but cannot be activated. Call `destroy()` to remove the bar and its menus.

## Navigation menu

Group site links in a named navigation landmark. An item can go directly to a destination or open a list of related links.

<!-- example: run, shows "Products" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createNavigationMenu } from 'material-addons/components/navigation-menu';

const navigation = createNavigationMenu({
  label: 'Site navigation',
  current: '/catalog',
  items: [
    { label: 'Home', href: '/' },
    { label: 'Products', links: [
      { label: 'Catalog', href: '/catalog' },
      { label: 'New arrivals', href: '/new' },
    ] },
  ],
});

document.body.append(navigation.element);
```

Open a panel with Enter, Space, or a pointer. Tab and Shift+Tab follow the order of the links and buttons. Escape closes the panel and returns focus to its button. Clicking outside or moving focus out of the navigation closes the panel.

Pass the current destination's href to `setCurrent()` to update the page marker. Pass null to clear it. Call `destroy()` to remove the navigation and its listeners.

## Number field

Type a number or step with the buttons or Arrow Up and Arrow Down. Steps stay within the configured bounds. The step grid starts at the minimum or, when there is no minimum, at the initial number. An empty field uses zero before stepping.

<!-- example: run, shows "Sample weight" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createNumberField } from 'material-addons/components/number-field';

const form = document.createElement('form');
const weight = createNumberField({
  label: 'Sample weight',
  name: 'weight',
  value: 0.2,
  min: 0,
  max: 1,
  step: 0.1,
});

form.append(weight.element);
document.body.append(form);
```

`getValue()` returns a number or `null` for empty input and incomplete edits. Use `setValue()` for silent programmatic updates. The `input` event reports edits as they happen, and `change` reports committed edits.

Pass `name` to submit the number with a form. Native validation checks the range, step and required state on submission. Set `readOnly` to allow submission and lock editing, or set `disabled` to omit the field from submission.

## Checkbox group

Use a labeled group when a form offers several independent choices. Each option has a unique string value. The checked, enabled options submit under the same form name.

<!-- example: run, shows "Delivery options" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createCheckboxGroup } from 'material-addons/components/checkbox-group';

const form = document.createElement('form');
const delivery = createCheckboxGroup({
  label: 'Delivery options',
  name: 'delivery',
  options: [
    { label: 'Email', value: 'email' },
    { label: 'Text message', value: 'sms', disabled: true },
    { label: 'In-app', value: 'app' },
  ],
  value: ['email'],
  selectAllLabel: 'Select all delivery options',
});

form.append(delivery.element);
document.body.append(form);
```

Press Tab to reach each enabled checkbox and Space to toggle it. Select all reflects the enabled options and is mixed when only some are checked. Bulk changes leave disabled options as they are. The select-all checkbox has no form name.

`getValue()` returns all checked values in option order, including disabled choices. `setValue()` can update any choice, and `setDisabled()` disables or enables the whole group. `onChange` receives the new values after a user changes a choice or uses select all. Programmatic changes and form reset are silent. Reset restores the initial selection. Call `destroy()` to remove the group and its listeners.

## Popover

Use a popover to show interactive content beside a button. It fits below or above the trigger as space allows and aligns to the logical start by default.

<!-- example: run, shows "The project is open for feedback." -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createPopover } from 'material-addons/components/popover';

const trigger = document.createElement('button');
trigger.textContent = 'Project details';
document.body.append(trigger);

const content = document.createElement('p');
content.textContent = 'The project is open for feedback.';
const popover = createPopover({ trigger, label: 'About the project', content });
popover.open();
```

Name both the button and the surface. The surface uses the browser's non-modal popover, so Enter and Space open it, Tab moves through the controls, and Escape or an outside click dismisses it. Focus moves to the surface on open. Escape restores focus to the button when focus is inside.

Prefer a position below the button with `bottom-start` or `bottom-end`. Use `top-start` or `top-end` to prefer the space above. Call `open()` and `close()` for programmatic control. Call `destroy()` to remove the surface and restore the button's original attributes.

## Surface

Use a surface to give arbitrary content a themed background, shape, and elevation. The returned element is a plain div. Add padding or layout where you use it, and let child controls keep their native keyboard behavior. For card headers, media, and actions, use [Material's Card](https://md3.io/components/card/develop/).

<!-- example: run, shows "Delivery summary" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createSurface } from 'material-addons/components/surface';

const heading = document.createElement('h2');
heading.textContent = 'Delivery summary';
const surface = createSurface({ shape: 'large', elevation: 1, children: [heading] });
surface.style.padding = '16px';
document.body.append(surface);
```

The default is medium shape and elevation 0. Choose none, small, medium, or large for the shape, and 0 through 5 for elevation. Pass DOM nodes or strings as children, or append content to the returned element.

## Preview card

Attach a short description to a link. The preview opens on hover or keyboard focus and fits near the link. It closes on Escape, when the link leaves the viewport, or after focus and hover leave. Clicking or pressing Enter follows the link.

<!-- example: run, shows "Release guide" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createPreviewCard } from 'material-addons/components/preview-card';

const link = document.createElement('a');
link.href = '/release-guide';
link.textContent = 'Read the release guide';
document.body.append(link);

createPreviewCard({
  trigger: link,
  title: 'Release guide',
  description: 'Learn how to build and verify the release package.',
});

link.focus();
```

The description is available to assistive technology through the link. Use plain text in the preview and keep actions in the destination page. Call `destroy()` when removing the link.

## Layout

`createLayout` takes an array: a tag or a factory, a name when the item is to be read back, its options, then its children. It returns the root element and each named component.

<!-- example: run, shows "Send" -->
```javascript
import 'material/styles';
import { createLayout } from 'material-addons/layout';
import { createButton, createTextField } from 'material';

const layout = createLayout([
  'section', { class: 'contact' },
  [createTextField, 'name', { label: 'Name' }],
  [createButton, 'send', { text: 'Send', variant: 'filled' }],
]);

layout.get('send').on('click', () => console.log(layout.get('name').getValue()));

document.body.append(layout.element);
```

## Gestures

<!-- example: run, shows "Tap or swipe me" -->
```javascript
import { createGestureManager } from 'material-addons/gestures';

const card = document.createElement('div');
card.textContent = 'Tap or swipe me';
document.body.append(card);

const gestures = createGestureManager(card);

gestures.on('tap', ({ x, y }) => { card.textContent = `Tapped at ${x}, ${y}`; });
gestures.on('swipe', ({ direction }) => { card.textContent = `Swiped ${direction}`; });
gestures.on('longpress', () => { card.textContent = 'Long press'; });
```

When the element goes away, release the listeners:

<!-- example: continues -->
```javascript
gestures.destroy();
```

The gestures:

| Event | Fires on |
|-------|----------|
| `tap` | A press and release in place |
| `swipe`, and `swipeleft`, `swiperight`, `swipeup`, `swipedown` | A quick move in one direction |
| `longpress` | A press held, 500 ms by default |
| `pan` | A drag |
| `pinch` | Two fingers moving together or apart |
| `rotate` | Two fingers turning |

## Playground

Render live component examples with `renderPlayground` or `renderPlaygrounds` on the server. In the browser, use `createPlayground` to add the corner tools and fit the preview to its block. Import `material-addons/playground/styles` through a bundler that handles CSS, alongside the Material styles for the components you show.

Put `FIRST_FIT` in the page head to fit server-rendered figures while the browser parses the page.

Use `surfaceKit` for previews that open and close. It uses `SURFACE_EVENTS` to open a preview again, report its state and apply code edits.

## Entry points

| Import | From |
|--------|------|
| The form, the stepper, the colour picker, the colour conversions, the expansion panel, the skeleton, the avatar, the alert and the rating, plus the layout and gestures | `material-addons` |
| The alert factory and types | `material-addons/components/alert` |
| The alert element and its shadow styles | `material-addons/elements/alert`, `material-addons/elements/css/alert` |
| The avatar factory and types | `material-addons/components/avatar` |
| The avatar element and its shadow styles | `material-addons/elements/avatar`, `material-addons/elements/css/avatar` |
| The bar chart factory and types | `material-addons/components/bar-chart` |
| The bar chart element and its shadow styles | `material-addons/elements/bar-chart`, `material-addons/elements/css/bar-chart` |
| The breadcrumb factory | `material-addons/components/breadcrumb` |
| The breadcrumb elements and their shadow styles | `material-addons/elements/breadcrumb`, `material-addons/elements/css/breadcrumb` |
| The checkbox group factory and types | `material-addons/components/checkbox-group` |
| The context menu factory and types | `material-addons/components/context-menu` |
| The data grid factory and types | `material-addons/components/data-grid` |
| The expansion panel factories | `material-addons/components/expansion-panel` |
| The expansion panel elements | `material-addons/elements/expansion-panel` |
| The expansion panel's shadow styles | `material-addons/elements/css/expansion-panel` |
| The field wrapper factory and types | `material-addons/components/field-wrapper` |
| The fieldset factory and types | `material-addons/components/fieldset` |
| The image list factory and types | `material-addons/components/image-list` |
| The image list element and its shadow styles | `material-addons/elements/image-list`, `material-addons/elements/css/image-list` |
| The menubar factory and types | `material-addons/components/menubar` |
| The navigation menu factory and types | `material-addons/components/navigation-menu` |
| The navigation-tabs factory, server renderer and types | `material-addons/components/navigation-tabs` |
| The navigation-tabs element and its shadow styles | `material-addons/elements/navigation-tabs`, `material-addons/elements/css/navigation-tabs` |
| The number field factory and types | `material-addons/components/number-field` |
| The OTP field factory and types | `material-addons/components/otp-field` |
| The paginator factory | `material-addons/components/paginator` |
| The paginator element and its shadow styles | `material-addons/elements/paginator`, `material-addons/elements/css/paginator` |
| The popover factory and types | `material-addons/components/popover` |
| The preview card factory and types | `material-addons/components/preview-card` |
| The rating factory and types | `material-addons/components/rating` |
| The rating element and its shadow styles | `material-addons/elements/rating`, `material-addons/elements/css/rating` |
| The skeleton factory and types | `material-addons/components/skeleton` |
| The skeleton element and its shadow styles | `material-addons/elements/skeleton`, `material-addons/elements/css/skeleton` |
| The stepper factory | `material-addons/components/stepper` |
| The stepper element | `material-addons/elements`, `material-addons/elements/stepper` |
| The stepper's shadow styles | `material-addons/elements/css/stepper` |
| The surface factory and types | `material-addons/components/surface` |
| The table factory and types | `material-addons/components/table` |
| The timeline factory and types | `material-addons/components/timeline` |
| The timeline element and its shadow styles | `material-addons/elements/timeline`, `material-addons/elements/css/timeline` |
| The pre-upgrade styles | `material-addons/elements/preupgrade.css` |
| The layout | `material-addons/layout` |
| The shared chart core: series styles, scales, SVG plot, text alternative and point navigation | `material-addons/charts` |
| The gestures | `material-addons/gestures` |
| The playground factory, server renderers, surface helpers and types | `material-addons/playground` |
| Playground frame layouts and schema validation | `material-addons/playground/layouts`, `material-addons/playground/schema` |
| The playground stylesheet | `material-addons/playground/styles` |
| The same components, without the layout and gesture exports | `material-addons/components` |
| The React adapter | `material-addons/react` |
| The Vue adapter | `material-addons/vue` |
| The Solid adapter | `material-addons/solid` |
| The Svelte 5 adapter | `material-addons/svelte` |
| A component's constants | `material-addons/components/form/constants`, `material-addons/components/colorpicker/constants`, `material-addons/components/stepper/constants`, `material-addons/components/expansion-panel/constants`, `material-addons/components/skeleton/constants`, `material-addons/components/avatar/constants`, `material-addons/components/alert/constants`, `material-addons/components/rating/constants` |
| The stylesheet | `material-addons/styles` |

## Upgrading

The package was published as `mtrl-addons` up to 0.9.x; from 3.0.0 it is `material-addons`, for `material` 3. Two things change:

- Dependency: remove `mtrl-addons`; install `material-addons` beside `material`.

  ```bash
  npm uninstall mtrl-addons
  npm install material-addons material
  ```

- Import: `mtrl-addons` becomes `material-addons` in every specifier. The styles, layout, gestures and components subpaths change with it.

What each release changed, and what 0.8.0 removed (the virtual list and the viewport), is in the [changelog](CHANGELOG.md).

## Development

The component lists are generated from each component's `component.json`. Set `public` to create the standard package entry and use `barrel` for the exports that belong in the shared barrel. Add an entry-point row with `docs`. The usual stylesheet lives at `src/styles/components/_<name>.scss`. To include a browser check, add its title to `checks` and put the script at `scripts/check-<name>.mjs`.

To ship a custom element, add `element` to the metadata and put the wrapper at `src/elements/<name>.ts`. Its optional `barrel` lists the exports to include in the shared element entry. A matching `src/styles/elements/_<name>.scss` ships as registered shadow styles and as plain CSS.

Run `node scripts/generate-components.mjs` after changing those inputs and commit the generated files. The build and packed check discover the conventional module and its output paths. Existing special entries keep their explicit configuration.

```bash
bun install                 # dependencies
bun test                    # the tests
bun run ts:check            # the types
bun run dev                 # build into dist/, and again on each change
bun run build --production  # the build a release ships
bun run check:package       # the packed package: its files, its manifest, its entry points
bun run readme:check        # this file's examples, in Chromium
bun run check:avatar        # avatar styles, native activation, and adapters, in Chromium
bun run check:alert         # alert severities, variants, dismiss lifecycle, and adapters, in Chromium
bun run check:rating        # rating half steps, form value, and adapters, in Chromium
bun run check:stepper       # stepper focus and validation, in Chromium
bun run check:stepper-adapters # framework stepper bindings, in Chromium
bun run link:material       # use the material checkout in ../material
```

Some of them need something first.

- `check:package` compares the packed files with the release's list, so it needs the production build.
- The browser checks need a build and Chromium. Install Chromium with `npx playwright install chromium`.
- `link:material` needs `../material` to be built.

## Releasing

Until the trusted publisher is bound, publish by hand:

```bash
npm run release:pack
npm publish material-addons-<version>.tgz --access public
```

`release:pack` runs the types, tests, production build, packed package check and Chromium checks. `npm publish` tags a release `latest`. A pre-release passes `--tag next`.

Tag only on main: the release workflow refuses a `v*` tag whose commit is not on `origin/main`. A `v*` tag ruleset, so only the owner creates release tags, is recommended. The workflow creates the GitHub release as well, its notes taken from the released version's `CHANGELOG.md` section.

## Related

- [material](https://github.com/floor/material): the Material Design 3 component library this package extends.
- [md3.io](https://md3.io): the documentation and showcase site.

## License

MIT, see [LICENSE](LICENSE).
