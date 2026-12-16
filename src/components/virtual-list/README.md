## Virtual list

Create a windowed Material List from items with stable string or numeric IDs. Pass vlist plugins to enable features such as selection and groups. Their methods are available on the list instance. Each list must have a container with a defined size.

<!-- example: run, shows "Workshop contacts" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createVirtualList } from 'material-addons/virtual-list';
import { selection } from 'vlist';

const heading = document.createElement('h3');
heading.textContent = 'Workshop contacts';
const container = document.createElement('div');
container.style.height = '240px';
document.body.append(heading, container);

const contacts = createVirtualList({
  container,
  ariaLabel: 'Workshop contacts',
  variant: 'segmented',
  items: [
    { id: 'ada', headline: 'Ada Morrison' },
    { id: 'kai', headline: 'Kai Alvarez' },
    { id: 'sam', headline: 'Sam Reed' },
  ],
}, [selection({ mode: 'single' })]);

contacts.select('kai');
```

The example shows one selected contact. For a display list, call the factory without a plugin tuple. For a grouped contact directory, provide items ordered by group and pass vlist’s Groups plugin. Use a known row size for fixed-height content. If items have `disabled: true`, pass `isDisabled: (item) => item.disabled === true` to the Selection and A11y plugins you use so those rows are skipped during selection and keyboard navigation.
