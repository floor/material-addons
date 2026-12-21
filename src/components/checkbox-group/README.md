# Checkbox group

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
