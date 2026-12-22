# Virtual list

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

The adapter is factory-only: import `createVirtualList` from `material-addons/virtual-list`.
Optional Material helpers live in `material-addons/virtual-list/recipes`.
Their styles live in `material-addons/virtual-list/recipes.css` and are not in the shared stylesheet.
Each helper returns or wraps the native vlist plugin without a proxy API.
The peer range is Material `^3.22.0` for the core row renderer.
The runtime dependency is vlist `^3.12.0`.

# Options

| Option | Default | Behaviour |
| --- | --- | --- |
| `container` | required | An element or selector string for a container with a defined width and height. |
| `items` | `[]` | Keyed `ListItem` entries. Each needs a stable `id` whose string form is unique, plus Material row fields such as `headline`. |
| `variant` | `"standard"` | `"segmented"` adds the core segmented list gap, row corners and selection shapes. |
| `orientation` | `"vertical"` | `"horizontal"` scrolls along the inline axis with the default 56 px cross size and inline insets. |
| `overscan` | vlist default | Number of extra rows mounted beyond the visible window. |
| `ariaLabel` | none | Accessible name placed on the list content element. |
| `item` | `{ height: 56 }` vertical, `{ width: 56 }` horizontal; `{ width: 280 }` horizontal with `carousel()` | Main-axis `height` or `width`, `gap`, `striped`, `estimatedHeight` and `estimatedWidth` for measured rows. With `autosize()`, the adapter writes a 56 px estimate when no fixed size or estimate is set; without it, 56 px fixed. Carousel lists default to 280 px along the main axis when no size is set. Segmented gap defaults to 2 px; standard gap defaults to 0. A resolved CSS gap is read when `gap` is unset. |
| `status` | on for `data()` | Messages for the data() status area (`loading`, `empty`, `error`, `retry`), or `false` to omit it. |
| `reverse` | vlist default | Forwarded to vlist's scroll model. |
| `scroll` | vlist default | Forwarded to vlist's scroll configuration. |
| `defer` | vlist default | Forwarded to vlist's initial-render deferral. |

The adapter owns `classPrefix` and `padding`. It also owns `item.template`; caller values for those fields are ignored so Material row painting stays in control. Its engine prefix follows the active library prefix (default `mtrl-virtual-list-engine`); vertical block insets are 8 px and horizontal inline insets are 8 px.

A missing container throws a "Container not found" error. Heights and widths must be positive numbers. Disabled rows need an `isDisabled` predicate on the Selection or A11y plugin you pass.

# Rows and geometry

Rows are core Material List items painted by `renderListRow` into vlist's pooled hosts. They use the core `ListItem` fields: headline, supporting text, overline, line count, leading and trailing slots, disabled state, inset dividers and subheaders.

Fixed heights follow the core 56, 72 and 88 dp line minima. Set `item.height` or a per-index function when content uses a different fixed or measured size.

The segmented gap comes from the resolved CSS gap, unless `item.gap` is set. That includes zero, rem and calc values. Segmented rows whose height reaches 80 px take the core top-aligned modifier.

The viewport carries the core `mtrl-list` class and the content carries `mtrl-list__content`. Only data rows carry `mtrl-list__item`. A divider carries `mtrl-list__divider` with `role="separator"`. A subheader carries `mtrl-list__subheader` with `role="presentation"`.

Segmented rows use the core 2 dp gap, 4 dp inner corners and 16 dp outer corners. Selected rows take the 16 dp shape and secondary-container colours. Hover, pressed, focus, selected and disabled states come from core List layers and tokens. Striped rows alternate the core surface row colour with the Material surface-container-low role; selected rows keep the core secondary-container colour.

The active option ring is the Material 3 dp secondary inset ring. The scrollbar maps outline-variant, outline and on-surface-variant to its thumb states with the full shape token.

Styles use Material colour, shape and motion tokens and springs; there are no literal colour, duration or radius values. Forced colours use system colours for the ring and thumb, and reduced motion removes the scrollbar fade.

Vertical right-to-left layouts follow logical properties and the container direction, including the scrollbar side. Horizontal right-to-left layouts throw vlist's explicit error; keep horizontal lists left-to-right.

# Plugins and methods

Pass a plugin tuple as the second argument; the returned list keeps vlist's native methods, events and disposer without a proxy API. M1 covers Selection, A11y, Groups and Scrollbar; M2a adds AutoSize, Data, Page and Snapshots; M2b adds the action/control path and helpers for Search, Sortable, Transition and Carousel from `material-addons/virtual-list/recipes`.

| Plugin | Behaviour | Methods |
| --- | --- | --- |
| `selection()` | Keyboard and pointer selection in single or multiple mode, pressed state and disabled skipping. | `select`, `deselect`, `toggleSelect`, `selectAll`, `clearSelection`, `getSelected`, `getSelectedItems`, `selectNext`, `selectPrevious` |
| `a11y()` | Listbox roles, active-option tracking and complete keyboard navigation when no selection plugin owns them. | none |
| `groups()` | Sorted group headers, sticky presentation header and data-index mapping. | `getGroupLayout` |
| `scrollbar()` | Overlay scrollbar with track, thumb, drag and keyboard support. | `refreshScrollbar` |
| `autosize()` | Measures natural row heights with one observer, pins them, re-measures loaded media and applies top alignment. | `isMeasured`, `remeasure`, `setMeasuredSize`, `getMeasuredCount` |
| `data()` | Async pages, sparse placeholders, loading rows and status states; updates carry the adapter abort signal. | `reload`, `loadVisibleRange`, `loadInitial`, `getTotal`, `setTotal` |
| `page()` | Document scrollport mode with live app-bar insets, sticky headers and no nested scrollbar. | none |
| `snapshots()` | Anchor or legacy scroll capture and restore across list recreation and density changes. | `getScrollSnapshot`, `restoreScroll` |
| `materialSearch()` | vlist `search()` preset with `position: "none"` and highlighting scoped to `.mtrl-list__text`; pair with a core Search bar. | `setQuery`, `getQuery`, `nextMatch`, `prevMatch`, `getMatches`, `openSearch`, `closeSearch` |
| `materialSortable()` | vlist `sortable()` with the Material 48 dp handle target, scoped themed ghost and spatial timing. | `isSorting` |
| `materialTransition()` | vlist `transition()` with Material enter/exit timings and reduced-motion off. | `insertItem`, `removeItem`, `removeItems` |
| `materialCarousel()` | vlist `carousel()` with Material presets, gaps, snap defaults and keylines. | `next`, `prev`, `goTo`, `getCarouselState` |

Selection and A11y own the listbox keyboard when either is present. Pass the same `isDisabled` predicate to both when disabled rows should be skipped for selection, focus, initial selection and `selectAll`.

Groups expects sorted items and a header template; `aria-setsize` counts data rows only. In a display list a group header is `role=listitem` with its heading kept; in a listbox the header and headings are `role=presentation`. Scrollbar works with vertical and horizontal lists and keeps a stable gutter when asked.

AutoSize reads `item.estimatedHeight` or `item.estimatedWidth`. The adapter supplies a 56 px estimate when `autosize()` is in the plugin tuple and neither a fixed size nor an estimate is set. Core media slots keep their 100×56 video and 114×64 three-line boxes. No second observer is created per row.

Data rows that have not loaded render as inert, hidden placeholders with the core List text mask. The list root carries `aria-busy` while loading. One status region presents loading, empty and error states with a core loading indicator and a core Retry button; pass `status: false` to omit it.

When Data is combined with selection or A11y, include placeholder rows in the `isDisabled` predicate if keyboard navigation should skip them. Pointer interaction is already excluded by the inert placeholders.

Page mode follows the document scrollport and keeps the sticky group header below the caller's `scrollPadding.top` band. Pass a function for that inset when an app bar changes height. The viewport exposes no nested overflow and keeps one document scrollbar.

Snapshots supports anchor restoration. Use `virtualListSnapshotKey` with the dataset, order, filter and revision to scope an `autoSave` key. Use `restoreVirtualListSnapshot` to filter obsolete selection and focus IDs and suppress motion while restoring. Both helpers are optional; the native plugin methods remain available.

The returned list also exposes vlist's core API:

| Area | API |
| --- | --- |
| Data | `items`, `total`, `getItemAt`, `getIndexById`, `setItems`, `appendItems`, `prependItems`, `insertItem`, `updateItem`, `removeItem`, `removeItems` |
| Scroll and geometry | `element`, `scrollToIndex`, `getScrollPosition`, `remeasureItem` |
| Lifecycle and events | `on`, `off`, `destroy` |

Update items immutably through those methods so mounted rows repaint from the new item identity.

# Action and control mode

Rows with real buttons, checkboxes, radios or switches use the `materialActions` recipe.
Do not pass `selection` or `a11y` with it.
Action mode conflicts with both listbox plugins and keeps display list semantics.

Each data row gets a real action button over the row.
The button is named by the core headline and described by supporting text.
It is disabled when the item is disabled.
Real controls in slots stay independent siblings above the action.
No synthetic ripple markup is added.

A single delegated listener on the list content calls `onAction`.
The payload has the item, index, ID, button and original event.
It ignores nested lists and disabled rows.
Pass `pressed` to set `aria-pressed` on a toggle action.

If a focused action or real control leaves the mounted window, focus parks on the viewport.
It is restored to the same control by stable ID and control order.
Restoration happens only while focus is still parked in the same document or shadow root.
Moving focus elsewhere cancels restoration.
Removing the focused row parks focus and never restores a removed ID.
With `materialTransition`, vlist's adjacent-row focus restoration runs first.

# Search, Sortable, Transition and Carousel

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import 'material-addons/virtual-list/recipes.css';
import { createSearch } from 'material/components/search';
import { createVirtualList } from 'material-addons/virtual-list';
import { bindVirtualListSearch, materialSearch } from 'material-addons/virtual-list/recipes';

const bar = createSearch({ placeholder: 'Search contacts', expandOnFocus: false });
document.body.append(bar.element);
const list = createVirtualList({ container, items }, [materialSearch()]);
const binding = bindVirtualListSearch(list, bar);
```

Import the recipes stylesheet only when using recipe helpers.
The base virtual list needs material-addons/styles only.

Search operates on the local collection.
For remote data use a new `data()` query through your adapter instead of search.

`materialSearch({ mode: "navigate" })` keeps all rows and jumps with `nextMatch` and `prevMatch`.
`bindVirtualListSearch` uses `setQuery` and preserves input focus and caret.
It waits for IME composition end before filtering.
The core Search bar stays outside the match scope.

One status region announces result counts or "No results" once.
Pass a `status` element or custom `text` to localise it.
Highlight marks sit only inside `.mtrl-list__text` and use the tertiary-container pair.
The current navigate mark uses tertiary and on-tertiary.
Search also pairs with `groups()`.

`materialSortable` wraps vlist sortable with a Material handle and themed ghost.
`createVirtualListSortHandle()` returns a decorative 24 dp handle icon in a 48 dp pointer target.
The drag ghost stays in the themed list root and copies Material row modifiers.
It uses core elevation level 3 and the dragged state layer.

The exported `VIRTUAL_LIST_SORT_HANDLE` and `VIRTUAL_LIST_SORT_GHOST` constants name the default prefix only. Both `createVirtualListSortHandle()` and `materialSortable()` follow the active library prefix.
The handle adds no second tab stop; the listbox row owns keyboard grab and drop.

The ghost is inert, unnamed and has no copied IDs.

Row shifts use the fast-spatial spring (425 ms) through a scoped timing override.
The application persists `sort:end` once and restores order on `sort:cancel`.
The cancel payload carries `originalItems`.
Pointer, touch, keyboard, edge scroll and zoom are covered in both engines.

`materialTransition` wraps vlist transition with Material enter and exit timings (200 ms).
Insert eases in decelerated and remove accelerates out.
Reduced motion drops insert and remove motion when the plugin is created.
Exit copies are inert, aria-hidden and carry no copied IDs.

Single and batch removals emit `remove:end` once per ID.
Focus moves to an adjacent row.
CSS transitions are off recycled rows while scrolling or settling.

`materialCarousel` wraps vlist carousel with Material presets and keylines.
It supports multi, hero, hero-center, uncontained and full variants.
Gaps default to 8 dp, or 16 dp for full, and snap is on except uncontained.
Carousel lists default to 280 px along the main axis when no size is set.

Slides use the core corner token through `--mtrl-carousel-corner` (28 dp default).
Leading media is cropped to the focal width with `object-fit: cover`.
The text overlay opacity follows `--vlist-carousel-role-weight`.
The full-screen focus ring is 3 dp secondary at 2 dp outside the keyline.
Inline inset keeps that ring unclipped.

Reduced motion keeps uniform slide sizing and instant navigation.
Carousel excludes Groups, AutoSize, Search, Sortable and Page.
Each rejected pairing throws vlist's explicit error.
Horizontal RTL keeps vlist's explicit error; vertical RTL lists are supported.

# Rejected plugin combinations

Carousel conflicts with Groups, AutoSize, Search, Sortable and Page.
Search conflicts with Data, Tree and Carousel.
Action mode conflicts with Selection and A11y.

Sortable conflicts with Grid, Masonry, Table, Tree and Carousel.
Transition conflicts with Grid, Table and Masonry.
Duplicate plugins throw vlist's duplicate-plugin error.
Grid, Table, Tree and Masonry are outside this adapter's scope.
Horizontal RTL throws `vlist: horizontal RTL lists are not supported; use a vertical list, or an LTR container`.

# Comparisons with core List and Carousel

Core List selectable rows use the same action button, interactive row class and state layer.
The virtual list adds pool recycling, focus parking and delegated activation.

Core Carousel and the virtual carousel share the 28 dp corner token, cover media, role-weight overlay and gaps.

Differences are recorded rather than claimed as inherited conformance.
The virtual carousel keeps the adapter's 8 px inline inset; core uses 16 px container padding.
It always uses the vlist wrap engine; core clamps at its ends unless `loop`.
Overlay text uses a solid scrim instead of core's gradient.
The full preset is horizontal on a horizontal list; core full-screen is vertical.

Both engines are checked for sliver widths, corners, focus, repeated navigation, wheel input, resize and reduced motion.

# Accessibility and keyboard

A display list uses native list semantics. The content is a `role="list"` with `role="listitem"` rows. Dividers use `role="separator"` and subheaders use `role="presentation"`.

The display content is also a single tab stop so keyboard users can scroll the list. Group headings stay accessible inside their listitem in display mode; in a listbox they are presentational.

Adding `a11y()` or `selection()` turns the content into a listbox with a single tab stop and an active option. Options expose selected state, position and set size, and structural rows stay presentational.

Keyboard navigation covers Arrow Up and Arrow Down, Home, End, Page Up and Page Down while skipping disabled rows. Selection and A11y accept Space and Enter to select.

When the active option leaves the mounted window, its reference is cleared and restored by keyed ID when the row returns. Focus stays on the list content while rows recycle, selected rows keep their state, and disabled rows stay disabled.

A11y and Selection own vlist's selection announcements. The data() status region announces loading, empty and errors; other application messages need your own status element.

# Lifecycle

`destroy()` removes list DOM, pooled rows, row bindings, status components and plugin listeners, and is safe to call twice. Recycling releases adapter classes, segment and top-alignment stamps, placeholder state, disabled attributes and row bindings before a pooled host is repainted, so stale state does not leak.

The minified gzip budget is 4 KiB for the component and 15 KiB combined with the vlist engine base.
`bun run size:virtual-list` fails above either budget and reports the recipes entry and each plugin delta.

The factory measures 2.71 KiB with the carousel default size; the shared stylesheet is 1.25 KiB.
The component measures 3.96 KiB and combined initial 14.24 KiB.
The optional recipes entry builds separately at 3.25 KiB JS and 1.38 KiB CSS gzip.
The default factory and shared stylesheet do not carry recipe helpers or recipe styles.
