## Virtual list

Render a windowed Material List from keyed items with vlist. The adapter mounts Material List anatomy and styles on vlist's viewport, content and pooled rows, and returns vlist's list API with the native methods of the plugins you pass.

Material Design 3 has no dedicated Virtual list component, so this adapter makes no component-level conformance claim; it uses Material List anatomy and tokens.

<!-- example: run, shows "Workshop contacts" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createVirtualList } from 'material-addons/virtual-list';
import { selection } from 'vlist';

const heading = document.createElement('h3');
heading.textContent = 'Workshop contacts';
const container = document.createElement('div');
container.style.height = '240px';
document.body.append(heading, container);

const contacts = createVirtualList({
  container,
  ariaLabel: 'Workshop contacts',
  variant: 'segmented',
  items: [
    { id: 'ada', headline: 'Ada Morrison' },
    { id: 'kai', headline: 'Kai Alvarez' },
    { id: 'sam', headline: 'Sam Reed' },
  ],
}, [selection({ mode: 'single' })]);

contacts.select('kai');
```

The example shows one selected contact. For a display list call the factory without a plugin tuple. For a grouped directory order items by group and pass the Groups plugin. Give items a stable id and keep per-row heights known when content has a fixed height.

The adapter is factory-only: import `createVirtualList` from `material-addons/virtual-list`. The peer range is Material `^3.20.1` for the core row renderer. The runtime dependency is vlist `^3.12.0`, which carries the eligibility and option-ID fixes.

## Options

| Option | Default | Behaviour |
| --- | --- | --- |
| `container` | required | An element or selector string for a container with a defined width and height. |
| `items` | `[]` | Keyed `ListItem` entries. Each needs a stable `id` whose string form is unique, plus Material row fields such as `headline`. |
| `variant` | `"standard"` | `"segmented"` adds the core segmented list gap, row corners and selection shapes. |
| `orientation` | `"vertical"` | `"horizontal"` scrolls along the inline axis with the default 56 px cross size and inline insets. |
| `overscan` | vlist default | Number of extra rows mounted beyond the visible window. |
| `ariaLabel` | none | Accessible name placed on the list content element. |
| `item` | `{ height: 56 }` vertical, `{ width: 56 }` horizontal | Main-axis `height` or `width`, `gap`, `striped`, `estimatedHeight` and `estimatedWidth` for measured rows. Segmented gap defaults to 2 px; standard gap defaults to 0. |
| `reverse` | vlist default | Forwarded to vlist's scroll model. |
| `scroll` | vlist default | Forwarded to vlist's scroll configuration. |
| `defer` | vlist default | Forwarded to vlist's initial-render deferral. |

The adapter owns `classPrefix` and `padding`. It also owns `item.template`; caller values for those fields are ignored so Material row painting stays in control. The fixed prefix is `mtrl-virtual-list-engine`; vertical block insets are 8 px and horizontal inline insets are 8 px.

A missing container throws a "Container not found" error. Heights and widths must be positive numbers. Disabled rows need an `isDisabled` predicate on the Selection or A11y plugin you pass.

## Rows and geometry

Rows are core Material List items painted by `renderListRow` into vlist's pooled hosts. They use the core `ListItem` fields: headline, supporting text, overline, line count, leading and trailing slots, disabled state, inset dividers and subheaders.

Fixed heights follow the core 56, 72 and 88 dp line minima. Set `item.height` or a per-index function when content uses a different fixed or measured size.

The viewport carries the core `mtrl-list` class and the content carries `mtrl-list__content`. Only data rows carry `mtrl-list__item`. A divider carries `mtrl-list__divider` with `role="separator"`. A subheader carries `mtrl-list__subheader` with `role="presentation"`.

Segmented rows use the core 2 dp gap, 4 dp inner corners and 16 dp outer corners. Selected rows take the 16 dp shape and secondary-container colours. Hover, pressed, focus, selected and disabled states come from core List layers and tokens.

The active option ring is the Material 3 dp secondary inset ring. The scrollbar maps outline-variant, outline and on-surface-variant to its thumb states with the full shape token.

Styles use Material colour, shape and motion tokens and springs; there are no literal colour, duration or radius values. Forced colours use system colours for the ring and thumb, and reduced motion removes the scrollbar fade.

Vertical right-to-left layouts follow logical properties and the container direction, including the scrollbar side. Horizontal right-to-left layouts throw vlist's explicit error; keep horizontal lists left-to-right.

## Plugins and methods

Pass a plugin tuple as the second argument; the returned list keeps vlist's native methods, events and disposer without a proxy API. M1 covers Selection, A11y, Groups and Scrollbar.

| Plugin | Behaviour | Methods |
| --- | --- | --- |
| `selection()` | Keyboard and pointer selection in single or multiple mode, pressed state and disabled skipping. | `select`, `deselect`, `toggleSelect`, `selectAll`, `clearSelection`, `getSelected`, `getSelectedItems`, `selectNext`, `selectPrevious` |
| `a11y()` | Listbox roles, active-option tracking and complete keyboard navigation when no selection plugin owns them. | none |
| `groups()` | Sorted group headers, sticky presentation header and data-index mapping. | `getGroupLayout` |
| `scrollbar()` | Overlay scrollbar with track, thumb, drag and keyboard support. | `refreshScrollbar` |

Selection and A11y own the listbox keyboard when either is present. Pass the same `isDisabled` predicate to both when disabled rows should be skipped for selection, focus, initial selection and `selectAll`.

Groups expects sorted items and a header template; `aria-setsize` counts data rows only. In a display list a group header is `role=listitem` with its heading kept; in a listbox the header and headings are `role=presentation`. Scrollbar works with vertical and horizontal lists and keeps a stable gutter when asked.

The returned list also exposes vlist's core API:

| Area | API |
| --- | --- |
| Data | `items`, `total`, `getItemAt`, `getIndexById`, `setItems`, `appendItems`, `prependItems`, `insertItem`, `updateItem`, `removeItem`, `removeItems` |
| Scroll and geometry | `element`, `scrollToIndex`, `getScrollPosition`, `remeasureItem` |
| Lifecycle and events | `on`, `off`, `destroy` |

Update items immutably through those methods so mounted rows repaint from the new item identity.

## Accessibility and keyboard

A display list uses native list semantics. The content is a `role="list"` with `role="listitem"` rows. Dividers use `role="separator"` and subheaders use `role="presentation"`.

The display content is also a single tab stop so keyboard users can scroll the list. Group headings stay accessible inside their listitem in display mode; in a listbox they are presentational.

Adding `a11y()` or `selection()` turns the content into a listbox with a single tab stop and an active option. Options expose selected state, position and set size, and structural rows stay presentational.

Keyboard navigation covers Arrow Up and Arrow Down, Home, End, Page Up and Page Down while skipping disabled rows. Selection and A11y accept Space and Enter to select.

When the active option leaves the mounted window, its reference is cleared and restored by keyed ID when the row returns. Focus stays on the list content while rows recycle, selected rows keep their state, and disabled rows stay disabled.

The adapter adds no separate live region or application announcements. A11y and Selection own vlist's status updates; provide your own status element for application messages.

## Lifecycle

`destroy()` removes list DOM, pooled rows, row bindings and plugin listeners, and is safe to call twice. Recycling releases adapter classes, segment stamps, disabled attributes and row bindings before a pooled host is repainted, so stale state does not leak.

The minified gzip budget is 4 KiB for the component and 15 KiB combined with the vlist engine base; `bun run size:virtual-list` fails above either budget.

The existing Long List component remains available alongside this adapter.
