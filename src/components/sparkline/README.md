# Sparkline

`createSparkline` draws one compact series as a line or a filled area, without axes, so it fits inline in a table cell or beside a number. Points keep a stable id, a null measurement breaks the line, and flat or zero data still renders a visible line. The chart offers a native data table, one polite live status and keyboard navigation.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createSparkline } from 'material-addons/components/sparkline';

const chart = createSparkline({
  data: {
    points: [
      { id: 'jan', value: 4 },
      { id: 'feb', value: 9 },
      { id: 'mar', value: null },
      { id: 'apr', value: 12 },
    ],
  },
  options: { unit: 'M', area: true, ariaLabel: 'Revenue trend' },
});

chart.on('pointfocus', (point) => console.log(point.id, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active point by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-sparkline>` element takes the data and options as properties, and these display settings as attributes: area, title, summary, unit, height, aria-label, include-zero and no-table. It emits `pointfocus` and `pointactivate` with the point detail.
