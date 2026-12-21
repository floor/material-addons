# Line and area chart

`createLineChart` draws one or more series as lines or filled areas over a category, numeric or time x axis. Each series keeps its colour slot and its dash (lines) or hatch (areas). A null measurement breaks the line instead of connecting across the gap. The chart offers a native data table, one polite live status and keyboard navigation.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createLineChart } from 'material-addons/components/line-chart';

const chart = createLineChart({
  data: {
    series: [
      { id: 'north', label: 'North', points: [
        { id: 'q1:north', x: 'q1', y: 12, label: 'Q1 2026' },
        { id: 'q2:north', x: 'q2', y: null, label: 'Q2 2026' },
        { id: 'q3:north', x: 'q3', y: 27, label: 'Q3 2026' },
      ] },
      { id: 'south', label: 'South', points: [
        { id: 'q1:south', x: 'q1', y: 9, label: 'Q1 2026' },
        { id: 'q2:south', x: 'q2', y: 14, label: 'Q2 2026' },
        { id: 'q3:south', x: 'q3', y: 21, label: 'Q3 2026' },
      ] },
    ],
  },
  options: { title: 'Revenue', unit: 'M', area: true, xAxisLabel: 'Quarter' },
});

chart.on('pointfocus', (point) => console.log(point.id, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active point by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-line-chart>` element takes the data and options as properties, and these display settings as attributes: area, x-scale, title, summary, unit, x-axis-label, value-axis-label, height, aria-label, no-legend and no-table. It emits `pointfocus` and `pointactivate` with the point detail.

<!-- example: fragment -->
```html
<m-line-chart id="chart" title="Revenue" unit="M" area></m-line-chart>
<script type="module">
  import 'material/styles';
  import 'material-addons/elements/css/line-chart';
  import { defineLineChart } from 'material-addons/elements/line-chart';
  defineLineChart();
  document.querySelector('#chart').data = data;
</script>
```
