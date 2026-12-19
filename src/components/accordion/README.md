## Accordion

Group related sections in a table-shaped disclosure list with the Material Drawer reveal motion. The look follows the add-ons table and the md3.io conformance summary: body-medium rows, outline-variant dividers and surface tones. The panel reveal keeps the Drawer grid track, scaleY, opacity and chevron timing.

Material Design 3 has no dedicated Accordion component, so this Accordion makes no component-level conformance claim. It composes core Material Drawer motion and state styles with general Material tokens.

<!-- example: run, shows "Workshop details" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createAccordion } from 'material-addons/components/accordion';

const title = document.createElement('h2');
title.textContent = 'Workshop details';

const details = createAccordion({
  rows: [
    {
      id: 'schedule',
      title: 'Schedule',
      supportingText: 'Tuesday, 10:00–12:00',
      expanded: true,
      content: 'Doors open at 09:45. Bring a laptop for the working session.',
    },
    {
      id: 'venue',
      title: 'Venue',
      badge: 'Room 4',
      renderContent: () => 'The workshop meets in the second-floor studio.',
    },
  ],
});

document.body.append(title, details.element);
```

The default layout is a one-column table: each section header is a table row and its panel opens below it between the same dividers. The factory is imported from `material-addons/components/accordion`; the peer range is Material `^3.20.1`, and the Accordion adds no runtime dependency.

## Options

| Option | Default | Behaviour |
| --- | --- | --- |
| `rows` | `[]` | Rows in display and keyboard order. |
| `layout` | `"sections"` | `"sections"` is the one-column table; `"table"` is reserved for the section 7 table layout follow-up. |
| `expandable` | rows with content | `"all"`, `"none"` or a predicate deciding which rows disclose. |
| `multiple` | `false` | `true` lets several rows stay open; `false` opens one at a time. |
| `density` | `0` | Material density step `0` to `-3`, scaling row height down 4 px per step to a 44 px floor. |
| `variant` | `"surface"` | `"plain"` is transparent; `"surface"` is the table surface; `"surface-container"` uses the surface-container-low shell with an open panel on surface. |
| `dividers` | `"full"` | `"full"`, `"inset"` (16 px logical start) or `"none"`. |
| `chevron` | `"end"` | `"start"` or `"end"`, or an object with a position and a custom icon node or markup string. The default icon is the core expand-more glyph. |
| `motion` | `true` | `false` removes the transitions; reduced motion is always honoured. |
| `onOpen`, `onClose`, `onToggle` | none | Callbacks for the matching events. |

Row fields:

| Field | Default | Behaviour |
| --- | --- | --- |
| `id`, `title` | required | Unique non-empty id and visible label, also the button's accessible name. |
| `supportingText` | none | Secondary body-small line under the title. |
| `leadingIcon` | none | Decorative 24 px leading icon node. |
| `badge` | none | Optional trailing text, exposed as the button description with supporting text. |
| `expandable` | per `expandable` | Per-row override of the disclosure control. |
| `expanded` | `false` | Starts open; single mode honours the first expanded eligible row. |
| `disabled` | `false` | Disables the row and its controls. |
| `content` | none | String or node inserted in the panel at creation. |
| `renderContent` | none | Creates content on first expansion and takes precedence over content. |
| `onAction` | none | Adds a separate action button beside the disclosure toggle. |

## Events and API

Listen with `on` and `off` for the open, close and toggle events, each carrying id and expanded. The matching `onOpen` and `onClose` callbacks receive the same detail. The `onToggle` callback receives it too.

| API | Behaviour |
| --- | --- |
| `open(id)`, `close(id)`, `toggle(id)` | Expand or collapse one row, emitting the matching events. |
| `openAll()`, `closeAll()` | Open every expandable enabled row in multiple mode, or the first one in single mode; close all open rows. |
| `isOpen(id)`, `getExpanded()` | Read one row or the open row ids. |
| `setExpanded(id, expanded)` | Silently sets state without events. |
| `updateRow(id, patch)` | Replaces a row's fields and rebuilds while preserving open state. |
| `setRows(rows)` | Replaces the rows and keeps open state for retained rows. |
| `destroy()` | Removes listeners, ripple bindings, row DOM and the root; safe to call twice. |

The element form is `<m-accordion-list>` from `material-addons/elements/accordion`. Its shadow styles are in `material-addons/elements/css/accordion`.

Its scalar options are attributes for layout, multiple, density, variant, dividers, chevron, motion and expandable. Its rows property takes the row array and it emits open, close and toggle events.

The legacy `<m-accordion>` element from the expansion-panel contract stays unchanged.

## Accessibility and keyboard

Each disclosure is a native button inside an h3 heading, with `aria-expanded` and `aria-controls` for its region panel. A split row keeps the action and toggle as separate sibling buttons so interactive content is never nested.

Closed panels are `inert` and visibility-hidden after the reveal; focus inside a panel returns to its toggle before collapse, including inside a shadow root. Tab visits every enabled control in order. Arrow Down, Arrow Up, Home and End move between enabled controls and skip disabled rows; Enter and Space toggle the focused disclosure.

The Accordion adds no live region. Write state changes into your own status element when application announcements are needed.

## Styling and lifecycle

The default surface uses the table look from the add-ons table and the md3.io conformance summary. Hover, focus, pressed and ripple states use core Drawer state-layer rules and the real core ripple; the focus ring is the core 3 dp secondary ring. Forced colours use CanvasText and Highlight system colours.

All motion uses core Drawer section tokens and springs; reduced motion and `motion: false` remove the transitions. Each refresh releases adapter-owned state on recycled rows, and `destroy()` tears down controls, ripple bindings and lazy content.

The minified gzip budget is 3 KiB for the component JS and 1 KiB for its CSS. The browser check enforces both budgets and rejects colour, duration and radius literals.
