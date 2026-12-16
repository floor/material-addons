## Accordion

Use the Accordion to group related sections under disclosure buttons.
The defaults are `variant: 'plain'` and `highlightExpanded: false`, which
use the Material Drawer header and reveal styles.

<!-- example: run, shows "Workshop details" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createAccordion } from 'material-addons/components/accordion';

const title = document.createElement('h2');
title.textContent = 'Workshop details';

const details = createAccordion({
  items: [
    {
      id: 'schedule',
      label: 'Schedule',
      supportingText: 'Tuesday, 10:00–12:00',
      expanded: true,
      content: 'Doors open at 09:45. Bring a laptop for the working session.',
    },
    {
      id: 'venue',
      label: 'Venue',
      badge: 'Room 4',
      renderContent: () => 'The workshop meets in the second-floor studio.',
    },
  ],
});

document.body.append(title, details.element);
```

Set `variant: 'segmented'` to group the sections on separate rounded
surfaces. The outlined, filled, and elevated variants offer other surface
treatments. Set `highlightExpanded: true` to show the Drawer active pill
on expanded headers.

Trailing text supplied through `badge` is an optional Accordion slot with
no counterpart in the default Drawer section header.

By default, opening a section closes the previously open section. Set
`multiple` to allow independent expansion. An item can supply content at
creation or use `renderContent` to create it on first expansion. Set
`onAction` to give the item label a separate action beside its toggle.

Headers are native buttons. Tab moves through the enabled controls and
Enter or Space toggles a section. Use the up and down arrows, Home, or End
to move between enabled disclosure buttons. Closing a panel moves focus
to its toggle when focus was inside.

Use `getExpanded()` to read the open section IDs and `setExpanded()` to
change a section without firing the user callback. Call `destroy()` to
remove the Accordion and release its listeners.

The legacy Accordion API is available from the expansion-panel entry and
existing package barrels. Use the dedicated Accordion subpath for the
configuration shown here.
