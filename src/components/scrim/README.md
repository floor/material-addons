## Scrim

Use a Scrim to dim a region of the page. Put it after the content inside a
positioned container. The application controls visibility and dismissal.

<!-- example: run, shows "Workshop preview" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createScrim } from 'material-addons/components/scrim';

const preview = document.createElement('section');
preview.style.position = 'relative';
const title = document.createElement('h2');
title.textContent = 'Workshop preview';
const schedule = document.createElement('p');
schedule.textContent = 'Design workshop · Thursday at 10:00';
const scrim = createScrim({ visible: true });
preview.append(title, schedule, scrim);

const toggle = document.createElement('button');
toggle.type = 'button';
toggle.textContent = 'Dim preview';
const setDimmed = (dimmed) => {
  scrim.hidden = !dimmed;
  toggle.setAttribute('aria-pressed', String(dimmed));
};
setDimmed(true);
toggle.addEventListener('click', () => setDimmed(scrim.hidden));
scrim.addEventListener('click', () => setDimmed(false));
document.body.append(toggle, preview);
```

Set the element's `hidden` property to change visibility. The overlay uses the
Material scrim color and defaults to 32% opacity. Override
`--mtrl-scrim-opacity` on your container to change the dimming.

The Scrim is decorative and stays out of the focus order. Provide a separate
keyboard-accessible control for dismissal, as the example does. Focus and
page scrolling keep their native behavior.
