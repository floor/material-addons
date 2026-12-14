## Page indicator

Show a named position such as “Page 2 of 5.” The indicator announces changes politely and adds decorative dots for up to seven pages. The current dot is wider than the other dots. Use your own controls to navigate between pages.

<!-- example: run, shows "Page 2 of 5" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createPageIndicator } from 'material-addons/components/page-indicator';

const indicator = createPageIndicator({ label: 'Photo gallery', current: 2, total: 5 });
document.body.append(indicator.element);
```

Page numbers start at 1. Call `setPosition(current, total)` when the visible page or total changes. Omit the total to keep the previous count. The indicator requires an integer position inside the supplied range.
