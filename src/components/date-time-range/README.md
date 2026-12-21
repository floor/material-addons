## Date-time range

Use the Date-time range to select the start and end of an event. It combines
the Material range calendar with minute-precision time dialogs. You can also
type both dates directly.

<!-- example: run, shows "Workshop window" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createDateTimeRange } from 'material-addons/components/date-time-range';

const range = createDateTimeRange({
  label: 'Workshop window',
  name: 'workshopWindow',
  value: '2026-03-08T02:30/2026-03-08T04:00',
  required: true,
});

const form = document.createElement('form');
const submit = document.createElement('button');
submit.type = 'submit';
submit.textContent = 'Submit';
const reset = document.createElement('button');
reset.type = 'reset';
reset.textContent = 'Reset';
const result = document.createElement('output');
result.setAttribute('aria-label', 'Workshop window submission');
form.addEventListener('submit', (event) => {
  event.preventDefault();
  result.value = String(new FormData(form).get('workshopWindow'));
});
form.append(range.element, submit, reset, result);
document.body.append(form);
```

A complete range uses `YYYY-MM-DDTHH:mm/YYYY-MM-DDTHH:mm`. Both sides are
local civil values with minute precision. Daylight-saving gaps and repeated
hours are accepted as written. The caller owns any conversion to an instant.
The end can match the start or come after it. Use typed dates for years 0001
through 0099 and calendar days skipped by the host time zone.

`getValue()` returns the complete value or `null`. Partial, invalid and
reversed ranges stay visible for correction and block native submission. A
fully empty range is valid when optional. A complete enabled range submits
once under `name`. Empty, invalid, unnamed and disabled ranges are omitted
from `FormData`. Canceling a picker leaves the previous edits in place.

`setValue(value)` accepts a complete range or `null` and rejects invalid
writes before changing the controls. `onChange(value)` fires when a user
edit changes the complete value. Setters and native resets are silent.
Reset restores the initial range and closes any picker. A canceled reset
keeps the edits. `setDisabled(disabled)` controls disabled state, and
`destroy()` removes the field and the picker dialogs.
