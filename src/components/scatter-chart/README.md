# Scatter chart

`createScatterChart` plots numeric x/y points on shared linear scales. Each series keeps its colour slot and its marker shape for the chart's lifetime, so a repeated role still reads as a different series. A missing measurement is left out of the plot, and the chart carries a native data table, one polite live status and keyboard navigation.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createScatterChart } from 'material-addons/components/scatter-chart';

const chart = createScatterChart({
  data: {
    series: [
      { id: 'north', label: 'North', points: [
        { id: 'n1', x: 1, y: 12 },
        { id: 'n2', x: 2, y: 18 },
        { id: 'n3', x: 3, y: null },
      ] },
      { id: 'south', label: 'South', points: [
        { id: 's1', x: 1, y: 9 },
        { id: 's2', x: 2, y: 14 },
        { id: 's3', x: 3, y: 21 },
      ] },
    ],
  },
  options: { title: 'Revenue by distance', unit: 'M', xAxisLabel: 'Distance', valueAxisLabel: 'Revenue' },
});

chart.on('pointfocus', (point) => console.log(point.id, point.x, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active point by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-scatter-chart>` element takes the data and options as properties, and these display settings as attributes: title, summary, unit, x-axis-label, value-axis-label, height, aria-label, no-legend and no-table. It emits `pointfocus` and `pointactivate` with the point detail.
