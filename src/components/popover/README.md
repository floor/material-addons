# Popover

Use a popover to show interactive content beside a button. It fits below or above the trigger as space allows and aligns to the logical start by default.

<!-- example: run, shows "The project is open for feedback." -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createPopover } from 'material-addons/components/popover';

const trigger = document.createElement('button');
trigger.textContent = 'Project details';
document.body.append(trigger);

const content = document.createElement('p');
content.textContent = 'The project is open for feedback.';
const popover = createPopover({ trigger, label: 'About the project', content });
popover.open();
```

Name both the button and the surface. The surface uses the browser's non-modal popover, so Enter and Space open it, Tab moves through the controls, and Escape or an outside click dismisses it. Focus moves to the surface on open. Escape restores focus to the button when focus is inside.

Prefer a position below the button with `bottom-start` or `bottom-end`. Use `top-start` or `top-end` to prefer the space above. Call `open()` and `close()` for programmatic control. Call `destroy()` to remove the surface and restore the button's original attributes.
