# Preview card

Attach a short description to a link. The preview opens on hover or keyboard focus and fits near the link. It closes on Escape, when the link leaves the viewport, or after focus and hover leave. Clicking or pressing Enter follows the link.

<!-- example: run, shows "Release guide" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createPreviewCard } from 'material-addons/components/preview-card';

const link = document.createElement('a');
link.href = '/release-guide';
link.textContent = 'Read the release guide';
document.body.append(link);

createPreviewCard({
  trigger: link,
  title: 'Release guide',
  description: 'Learn how to build and verify the release package.',
});

link.focus();
```

The description is available to assistive technology through the link. Use plain text in the preview and keep actions in the destination page. Call `destroy()` when removing the link.
