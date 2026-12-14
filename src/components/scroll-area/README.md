## Scroll area

Use a scroll area to give overflowing content a named, keyboard-focusable region. Set a size on the region so the browser can scroll the content that exceeds it. The native scrollbar uses Material colors where the browser supports them.

<!-- example: run, shows "Workshop schedule" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createScrollArea } from 'material-addons/components/scroll-area';

const schedule = document.createElement('ul');
for (const session of ['Welcome', 'Design tokens', 'Accessibility', 'Discussion', 'Wrap-up']) {
  const item = document.createElement('li');
  item.textContent = session;
  schedule.append(item);
}

const heading = document.createElement('h2');
heading.textContent = 'Workshop schedule';
const area = createScrollArea({ label: 'Schedule sessions', children: [schedule] });
area.style.maxBlockSize = '5rem';
document.body.append(heading, area);
```

Tab reaches the region and its interactive children in document order. Keyboard, wheel, touch, and scrollbar dragging use the browser's native scrolling. Horizontal content follows the inherited text direction. Set `dir` on the region when it differs from its surroundings.
