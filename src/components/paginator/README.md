# Paginator

A small standalone pager with two looks. The range look pairs an Items per page select with the live range and previous and next icon buttons; the dots look shows previous, one dot per page and next. Material Design 3 publishes no paginator, so the layout cites no component spec; the controls use material's icon button and select parts and M3 tokens. `page` is the model, 1-based and clamped to the page count.

The tokens and states follow [M3 color roles](https://m3.material.io/styles/color/roles) and [M3 interaction states](https://m3.material.io/foundations/interaction/states/applying-states), read 2026-12-20; every dot keeps the [48x48 touch target](https://m3.material.io/foundations/accessible-design/accessibility-basics), also read 2026-12-20.

<!-- example: run, shows "1–10 of 100" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createPaginator } from 'material-addons/components/paginator';

const paginator = createPaginator({ look: 'range', page: 1, pageSize: 10, total: 100 });
document.body.append(paginator.element);
```

The range default is `1–10 of 100` with an en dash. Set `pageSizes` for the select options. Set `pageSizeLabel` for its label, which defaults to `Items per page`. The select proposes page 1 with the chosen size, and a veto restores the selected option. This reshape removes the old numbered, siblingCount, boundaryCount, ends, firstLabel and lastLabel options without a deprecation step; `look` replaces them.

<!-- example: run, shows "Page 2 of 5" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createPaginator } from 'material-addons/components/paginator';

const paginator = createPaginator({ look: 'dots', page: 2, pageSize: 10, total: 50 });
const status = document.createElement('p');
status.textContent = `Page ${paginator.getPage()} of ${paginator.getPageCount()}`;
paginator.on('change', (event) => { status.textContent = `Page ${event.page} of ${paginator.getPageCount()}`; });
document.body.append(paginator.element, status);
```

Dots cap at `maxDots`, default 7. Past the cap a window of dots slides with the current page and keeps the active pill visible; the first and last dots shrink when more pages lie beyond them.

Each dot button has a 48x48 target while the mark stays small, and the dots form one tab stop that moves by roving tabindex with the arrow keys, Home and End. The current page dot carries `aria-current="page"`. The pill width change uses the M3 motion tokens and is instant under `prefers-reduced-motion`.

`goTo(page)` is the guarded move. It emits `beforechange`, and only then `change`; a prevented proposal leaves the model alone. `setPage` and `setPageSize` are silent and clamp. So are `setPageSizes` and `setTotal`.

<!-- example: fragment -->
```html
<m-paginator look="dots" page="2" page-size="10" total="50"></m-paginator>
```

<!-- example: fragment -->
```javascript
import 'material-addons/elements/css/paginator';
import { definePaginator } from 'material-addons/elements/paginator';

definePaginator();
```

The element defaults to the range look; `look="dots"` selects dots and `max-dots` caps the window. The element dispatches one cancelable change. Its detail is `{ page, pageSize }`, raised from the factory's beforechange. Calling `preventDefault()` leaves the page where it was. `pageSizes` is a property.

| Framework | Import | Component | Event |
| --- | --- | --- | --- |
| React | `material-addons/react` | `Paginator` | `onChange` |
| Vue | `material-addons/vue` | `MPaginator` | `@change` |
| Svelte 5 | `material-addons/svelte` | `Paginator` | `onchange` |
| Solid | `material-addons/solid` | `Paginator` | `onChange` |

## Size

Measured as standalone minified ESM bundles, gzipped, with `material` external; the element's bundle also has the factory external. `scripts/paginator-size.mjs` prints the row.

| Artifact | Gzip | Spec estimate |
| --- | ---: | ---: |
| Factory | 3,640 B | 1,600 B |
| Client element | 845 B | 700 B |
| Compiled stylesheet | 1,036 B | 900 B |
| Combined | 5,521 B | 3,200 B |
