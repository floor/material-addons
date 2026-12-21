# Layout

`createLayout` takes an array: a tag or a factory, a name when the item is to be read back, its options, then its children. It returns the root element and each named component.

<!-- example: run, shows "Send" -->
```javascript
import 'material/styles';
import { createLayout } from 'material-addons/layout';
import { createButton, createTextField } from 'material';

const layout = createLayout([
  'section', { class: 'contact' },
  [createTextField, 'name', { label: 'Name' }],
  [createButton, 'send', { text: 'Send', variant: 'filled' }],
]);

layout.get('send').on('click', () => console.log(layout.get('name').getValue()));

document.body.append(layout.element);
```
