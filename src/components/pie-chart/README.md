# Pie and doughnut chart

`createPieChart` draws labelled nonnegative slices in one radial chart. Each slice keeps its colour slot and its hatch, so a repeated role still reads as a different slice. The doughnut option opens a hole in the middle of the same chart. The chart offers a native data table, one polite live status and keyboard navigation.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createPieChart } from 'material-addons/components/pie-chart';

const chart = createPieChart({
  data: {
    slices: [
      { id: 'north', label: 'North', value: 42 },
      { id: 'south', label: 'South', value: 27 },
      { id: 'east', label: 'East', value: 19 },
      { id: 'west', label: 'West', value: 12 },
    ],
  },
  options: { title: 'Revenue share', unit: 'M', doughnut: true },
});

chart.on('pointfocus', (point) => console.log(point.id, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active slice by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-pie-chart>` element takes the data and options as properties, and these display settings as attributes: doughnut, inner-radius, title, summary, unit, height, aria-label, no-legend and no-table. It emits `pointfocus` and `pointactivate` with the slice detail.
