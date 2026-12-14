## Time text

`createTimeText` renders a live clock as a semantic inline `<time>` element. Its text is the current time formatted with `Intl.DateTimeFormat` from the caller's locale, time zone and hour cycle, and its `datetime` attribute carries the matching ISO instant. It updates on each minute boundary.

<!-- example: run, shows "Current time" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createTimeText } from 'material-addons/components/time-text';

const clock = createTimeText({
  options: { locale: 'en-GB', timeZone: 'UTC', hourCycle: 'h23' },
});

const line = document.createElement('p');
const label = document.createElement('span');
label.textContent = 'Current time';
line.append(label, ' ', clock.element);
document.body.append(line);
```

Material Design 3 has no dedicated Time text component, so this clock makes no component-level conformance claim. It is an original inline element styled from the general colour and type tokens.

`locale` accepts a BCP 47 tag or fallback list. `timeZone` takes an IANA zone. `hourCycle` takes one of h11, h12, h23 or h24. `null` resets any option to the runtime default. An unusable locale or zone falls back step by step to the runtime locale and zone rather than failing.

While the owner document is hidden the minute timer pauses. `visibilitychange` to visible reads the current time immediately, updates the text and `datetime`, and schedules the next minute boundary. Routine ticks emit no events and the component adds no live region or other speech, so a ticking clock is never announced automatically.

`update({ options })` patches the options, reformats the current time and realigns the timer; `getOptions` returns a shallow snapshot. `destroy` clears the timer, removes the `visibilitychange` listener and empties the element. The element is cleaned up when disconnected and rebuilt when reconnected.

The `<m-time-text>` element takes the options as a property and the locale, time-zone and hour-cycle display settings as attributes. It emits no events.
