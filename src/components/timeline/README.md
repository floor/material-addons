# Timeline

`createTimeline` renders a read-only chronological list of events. Each event has a stable id and a date, and the list uses native ordered-list and `<time>` elements so the order and machine-readable dates reach assistive technology. Dates are formatted with the caller's locale, and the content is supplied by the caller as text or a DOM node.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createTimeline } from 'material-addons/components/timeline';

const timeline = createTimeline({
  data: {
    events: [
      { id: 'created', date: '2026-03-02T09:30:00Z', content: 'Order created' },
      { id: 'packed', date: '2026-03-02T14:10:00Z', content: 'Order packed' },
      { id: 'shipped', date: '2026-03-03T08:05:00Z', content: 'Order shipped' },
    ],
  },
  options: {
    title: 'Order history',
    locale: 'en-GB',
    dateTimeFormat: { dateStyle: 'medium', timeStyle: 'short' },
  },
});

document.querySelector('#timeline').append(timeline.element);
```

`update({ data, options })` replaces the events and patches supplied options; `destroy` empties the figure. Events without a valid date are dropped, equal timestamps keep their input order, and `order: 'descending'` reverses the chronology.

The `<m-timeline>` element takes the data and options as properties, and these display settings as attributes: title, summary, locale, order and aria-label. It is read-only and emits no events.
