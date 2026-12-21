# Fieldset

Group related controls under a visible legend. Add a description when the group needs supporting text. Append the fieldset to the form that owns the controls.

<!-- example: run, shows "Delivery preferences" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createFieldset } from 'material-addons/components/fieldset';

const form = document.createElement('form');
const city = document.createElement('input');
city.name = 'city';
const label = document.createElement('label');
label.append('City ', city);

const group = createFieldset({
  legend: 'Delivery preferences',
  description: 'Used to prepare your delivery.',
  children: [label],
});

form.append(group.element);
document.body.append(form);
```

Set `group.element.disabled` to disable or re-enable the group. The browser handles inheritance for nested groups and retains each child's own disabled state. Submission and reset use normal form behavior.

Call `destroy()` to remove the fieldset, legend, and description. If the fieldset is mounted, its controls move into the same position in the parent. If it has no parent, its controls are released as detached nodes.
