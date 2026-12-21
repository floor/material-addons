# Form

The layout is an array of `[factory, name, options]`. A field named `info.<key>` is the data's `<key>`. Buttons named `submit` and `cancel` submit and reset the form; they are enabled once the user has changed a field.

<!-- example: run, shows "Save" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createForm } from 'material-addons';
import { createTextField, createSwitch, createButton } from 'material';

const form = createForm({
  layout: [
    [createTextField, 'info.name', { label: 'Name' }],
    [createTextField, 'info.email', { label: 'Email', type: 'email' }],
    [createSwitch, 'info.newsletter', { label: 'Newsletter' }],
    [createButton, 'cancel', { text: 'Cancel', variant: 'text' }],
    [createButton, 'submit', { text: 'Save', variant: 'filled' }],
  ],
  data: { name: 'Ada', email: 'ada@example.com', newsletter: true },
  onSubmit: async (data) => console.log('Saved', data),
  container: document.body,
});
```

Two calls set the data, and they differ in what the form makes of it:

| Call | Meaning | Afterwards |
|------|---------|------------|
| `form.setData(data, true)` | Load: the data is the new starting point | Not modified; the buttons are disabled |
| `form.setData(data)`, `form.setFieldValue(name, value)` | Change values, as an edit does | Modified while the data differs from its starting point; the buttons are enabled |

<!-- example: continues -->
```javascript
form.setData({ name: 'Grace', email: 'grace@example.com', newsletter: false }, true);
console.log(form.isModified()); // false: loaded

form.setData({ name: 'Grace H.' });
console.log(form.isModified()); // true: changed, so Save is enabled

const { valid, errors } = form.validate();
```

`isModified()` only reads the state. The form emits `state:change` when the state changes.

Options, methods and events: [md3.io/docs/components/form](https://md3.io/docs/components/form/).
