# Rating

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

## Size

`scripts/rating-size.mjs` prints the measured row. These are the targets that script prints against. The per-component ceiling is 5.0 KB.

| Artifact | Gzip target |
| --- | ---: |
| Factory | 2.2 KB |
| Client element | 1.0 KB |
| Compiled stylesheet | 1.0 KB |
| Combined | 4.2 KB |
