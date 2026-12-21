# Bar chart

`createBarChart` draws grouped or stacked columns, or horizontal bars, over a category axis. Every series keeps its colour slot and its dash, marker or hatch for the chart's lifetime, so a repeated role still reads as a different series. The chart carries a native data table, one polite live status and keyboard navigation, and each bar reports a stable point id.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createBarChart } from 'material-addons/components/bar-chart';

const chart = createBarChart({
  data: {
    categories: ['q1', 'q2'],
    series: [
      { id: 'north', label: 'North', points: [
        { id: 'q1:north', category: 'q1', value: 12 },
        { id: 'q2:north', category: 'q2', value: 18 },
      ] },
      { id: 'south', label: 'South', points: [
        { id: 'q1:south', category: 'q1', value: 9 },
        { id: 'q2:south', category: 'q2', value: 14 },
      ] },
    ],
  },
  options: { title: 'Revenue', unit: 'M', stacked: false },
});

chart.on('pointfocus', (point) => console.log(point.id, point.value));
document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces supplied data and patches supplied options without emitting interaction events; it keeps the active point by id. `destroy` releases the observer, listeners and owned nodes.

The `<m-bar-chart>` element takes the data and options as properties, and these display settings as attributes: orientation, stacked, title, summary, unit, category-axis-label, value-axis-label, height, aria-label, no-legend and no-table. It emits `pointfocus` and `pointactivate` with the point detail.

<!-- example: fragment -->
```html
<m-bar-chart id="chart" title="Revenue" unit="M"></m-bar-chart>
<script type="module">
  import 'material/styles';
  import 'material-addons/elements/css/bar-chart';
  import { defineBarChart } from 'material-addons/elements/bar-chart';
  defineBarChart();
  document.querySelector('#chart').data = data;
</script>
```
