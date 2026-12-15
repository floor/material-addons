## Link

`createLink` creates a native anchor with Material color, type and focus
styling. Use it for destinations such as another page or a section of the
current page.

<!-- example: run, shows "View return policy" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createLink } from 'material-addons/components/link';

const link = createLink({ label: 'View return policy', href: '#return-policy' });
const policy = document.createElement('section');
policy.id = 'return-policy';
const title = document.createElement('h2');
title.textContent = 'Return policy';
const details = document.createElement('p');
details.textContent = 'Return unused items within 30 days of delivery.';
policy.append(title, details);
document.body.append(link, policy);
```

The anchor handles browser navigation, keyboard activation, and link
context menus. Use meaningful link text and enter the destination in `href`.
Set `target` when you need a specific browsing context. For example, an
explicit target of `_blank` opens a new tab or window and uses `noopener`.
