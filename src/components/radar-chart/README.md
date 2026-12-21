# Radar chart

`createRadarChart` draws series values keyed by dimension as filled stars on one radial scale, with rings and dimension labels. Each series keeps its colour slot and its hatch for the chart's lifetime. A missing measurement breaks the series outline, explicit radial bounds are supported, and the chart carries a native data table, one polite live status and keyboard navigation.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createRadarChart } from 'material-addons/components/radar-chart';

const chart = createRadarChart({
  data: {
    dimensions: ['speed', 'range', 'comfort', 'cost', 'safety'],
    series: [
      { id: 'north', label: 'North', values: { speed: 4, range: 3, comfort: 5, cost: 2, safety: 4 } },
      { id: 'south', label: 'South', values: { speed: 3, range: 5, comfort: 4, cost: 3, safety: 5 } },
    ],
  },
  options: { title: 'Service comparison', min: 0, max: 5, unit: 'points' },
});

chart.on('pointfocus', (point) => console.log(point.id, point.dimension, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active vertex by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-radar-chart>` element takes the data and options as properties, and these display settings as attributes: title, summary, unit, height, aria-label, no-legend and no-table. It emits `pointfocus` and `pointactivate` with the vertex detail.
