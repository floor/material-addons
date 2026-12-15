## Duration picker

`createDurationPicker` edits an elapsed duration with native numeric inputs for
hours, minutes, and seconds. The fieldset legend names the group.

<!-- example: run, shows "Rest interval" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createDurationPicker } from 'material-addons/components/duration-picker';

const duration = createDurationPicker({
  label: 'Rest interval',
  name: 'restSeconds',
  value: 90,
  max: 3600,
});

const form = document.createElement('form');
const submit = document.createElement('button');
submit.type = 'submit';
submit.textContent = 'Submit';
const reset = document.createElement('button');
reset.type = 'reset';
reset.textContent = 'Reset';
const result = document.createElement('output');
result.setAttribute('aria-label', 'Duration submission result');
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const submitted = new FormData(form).get('restSeconds');
  // A duration of zero submits the string "0".
  result.value = submitted === null ? 'No duration submitted.' : `Submitted duration: ${submitted} seconds`;
});
form.append(duration.element, submit, reset, result);
document.body.append(form);
```

`getValue()` returns whole elapsed seconds or `null`. Zero is a complete
duration. Three blank inputs represent an empty duration. Fill all three parts
for a complete entry and use zero for unused units. Hours start at zero.
Minutes and seconds range from 0 to 59. The optional `max` caps the total
number of seconds and defaults to `Number.MAX_SAFE_INTEGER`.

Partial, invalid, and out-of-bounds edits stay visible and yield `null`.
Those edits block submission. An empty field also blocks submission when
`required` is set. A complete enabled duration submits one decimal integer
under `name`. Omit `name` or pass an empty name to omit the entry. Empty,
partial, invalid, and disabled values are omitted from `FormData`.

`setValue(value)` accepts a complete duration or `null`. Invalid writes
throw a `RangeError` without changing the controls. `onChange(value)` fires
only when a user edit changes the total-seconds value, including a change to
`null`. Setters and resets are silent.

Use `setDisabled(disabled)` to disable the group, or place it in a disabled
fieldset. Disabled controls retain their values and are excluded from form
validation and submission. A native form reset restores the initial duration.
A canceled reset keeps the edits. `destroy()` removes the picker.

The picker uses native controls and Material tokens. It makes no standalone
Material Design 3 component conformance claim.
