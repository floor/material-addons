## Event calendar

`createEventCalendar` renders a read-only month grid or chronological agenda from keyed events. The calendar is controlled: navigation, view controls and activating a month day emit `rangechange` proposals. Only `update` or `setOptions` commits the proposed view or date.

Material Design 3 has no dedicated Event calendar component, so version 1 makes no component-level conformance claim. It is an original composition using the core Button and Icon button components for its toolbar actions and the general Material colour, shape and type tokens. It adds no runtime dependency.

<!-- example: run, shows "Community workshop schedule" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createEventCalendar } from 'material-addons/components/event-calendar';

const calendar = createEventCalendar({
  data: {
    events: [
      { id: 'desk', title: 'Registration desk', allDay: true, start: '2026-12-14', end: '2026-12-18' },
      { id: 'keynote', title: 'Opening keynote', start: '2026-12-15T09:00:00Z', end: '2026-12-15T10:00:00Z' },
      { id: 'lab', title: 'Hands-on lab', start: '2026-12-15T09:30:00Z', end: '2026-12-15T11:00:00Z' },
      { id: 'handoff', title: 'Release handoff', start: '2026-12-15T23:30:00Z', end: '2026-12-16T00:30:00Z' },
      { id: 'showcase', title: 'Community showcase', start: '2026-12-16T14:00:00Z', end: '2026-12-16T16:00:00Z' },
      { id: 'planning', title: 'January planning', start: '2027-01-05T10:00:00Z', end: '2027-01-05T11:00:00Z' },
    ],
  },
  options: {
    view: 'month',
    date: '2026-12-15',
    timeZone: 'UTC',
    locale: 'en-US',
    firstDayOfWeek: 0,
    agendaDays: 7,
    ariaLabel: 'Community workshop schedule',
  },
});

calendar.on('rangechange', (request) => {
  calendar.setOptions({ view: request.view, date: request.date });
});

const heading = document.createElement('h3');
heading.textContent = 'Community workshop schedule';
const status = document.createElement('p');
status.setAttribute('role', 'status');
status.textContent = 'No event selected.';
calendar.on('eventactivate', (activation) => {
  status.textContent = `Selected event: ${activation.event.title}`;
});

const wrapper = document.createElement('section');
wrapper.append(heading, calendar.element, status);
document.body.append(wrapper);
```

The example opens on 15 December 2026 with a month grid. The overlapping "Opening keynote" and "Hands-on lab" sit on the same day, "Registration desk" covers 14–17 December as an all-day range, and "Release handoff" crosses midnight into 16 December. The previous and next buttons, the Today button, the Month and Agenda buttons, and activating a day or an event all run from the example handlers.

A second scenario is release planning in `America/New_York` with two repeated or skipped local hours. Set the agenda to start on 1 November 2026 to show the repeated 01:30 hour twice with distinct EST and EDT labels; a spring agenda on 8 March 2026 shows the missing 02:00 hour crossed by one event.

Timed events take a `Date`, epoch milliseconds or an offset-bearing ISO 8601 timestamp string, with an inclusive start and exclusive end instant. Offset-free strings are dropped so placement never depends on the host zone. All-day events set `allDay` true and take inclusive start and exclusive end date keys in `YYYY-MM-DD` form. Events are read in the display time zone, which defaults to `UTC`.

Options cover the initial view, anchor date, display time zone, locale, week start and agenda length. `getOptions` returns a snapshot with the resolved date key, and `getRange` returns the current visible range with an inclusive start and exclusive end. Invalid zones fall back to UTC and invalid events are dropped.

Selecting an event emits `eventactivate` with its id, a snapshot and whether the source was pointer or keyboard. The calendar has no live region and announces nothing on its own; the example mirrors activations into its own polite status element.

The month grid is a keyboard date grid with one roving tab stop. Arrows move by day or week, Home and End reach the week edges, and Enter or Space activates a day to request the agenda at that date. Focus returns to the same keyed day or event after an update, falling back to the active view control when that target is gone.

The `<m-event-calendar>` element takes data and options as properties, display settings as attributes, and forwards both events as composed CustomEvents.
