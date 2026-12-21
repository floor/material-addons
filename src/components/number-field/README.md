# Number field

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
