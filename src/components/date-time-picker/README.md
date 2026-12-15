## Date-time picker

`createDateTimePicker` combines an editable date and two Material picker dialogs
for a local calendar date and time. Include both stylesheets for the dialogs
and the surrounding field.

<!-- example: run, shows "Appointment" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createDateTimePicker } from 'material-addons/components/date-time-picker';

const appointment = createDateTimePicker({
  label: 'Appointment',
  name: 'appointment',
  value: '2026-03-08T02:30',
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
result.setAttribute('aria-label', 'Appointment submission result');
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const submitted = new FormData(form).get('appointment');
  result.value = `Submitted appointment: ${submitted}`;
});
form.append(appointment.element, submit, reset, result);
document.body.append(form);
```

`getValue()` returns the complete local value or `null`. Complete values use
the format `YYYY-MM-DDTHH:mm` and Gregorian years 0001 through 9999.
The string preserves wall time, including
hours in daylight-saving gaps and repeated clock hours. The application owns
any conversion to a timestamp. The optional `format: '12h'` changes the time
display and dialog while the value retains its 24-hour format.

Type a date directly or select one in the calendar and confirm it. Confirm the
time separately. Clear the date by editing its text and clear the time with
the Clear time button. Canceling a dialog keeps both previous parts. Use typed
date entry for years 0001 through 0099 and for local days skipped by the host
time zone.

When enabled, a complete value submits once under `name`. Omit `name` to skip
submission. Partial or invalid entries are omitted from form data and block
interactive submission. Both empty parts are valid for an optional field.
Disabled fields retain their value and are excluded from submission and
validation, including when a parent fieldset is disabled. A form reset restores
the initial value and closes both dialogs.

`setValue(value)` accepts a complete value or `null`. A malformed value throws
a `RangeError`. `onChange(value)` fires when a user edit changes the
complete value, including when the value becomes `null`. Setters and form
resets are silent. Use `setDisabled(disabled)` to control disabled state and
`destroy()` to remove the field and the dialog hosts.

This composition uses Material's Date picker and Time picker and styles the
surrounding controls with Material tokens. It makes no standalone Material
Design 3 component conformance claim.
