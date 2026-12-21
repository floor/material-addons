# Chart

One accessible SVG chart component in the theme's colours, driven by a tree-shakeable chart type value. Pass the type you need to `createChart`, and unused chart types stay out of your bundle.

## Chart types

| Type | Import | What it draws |
| --- | --- | --- |
| Bar | `chartBar` | Grouped, stacked or horizontal bars over a category axis |
| Line and area | `chartLine` | Multi-series lines or filled areas over category, linear or time axes |
| Scatter | `chartScatter` | Numeric x/y points on shared linear scales with marker shapes |
| Pie and doughnut | `chartPie` | Labelled nonnegative slices in a full circle or ring |
| Radar | `chartRadar` | Multi-series values keyed by dimension on a radial grid |
| Sparkline | `chartSparkline` | Compact single-series line or area with no axes |
| Gauge | `chartGauge` | Single reading arc over an explicit bounds track with thresholds |

## Factory

<!-- example: run, shows "Revenue" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createChart, chartBar } from 'material-addons/components/chart';

const chart = createChart({
  type: chartBar,
  data: {
    categories: ['q1', 'q2', 'q3'],
    series: [{
      id: 'north',
      label: 'North',
      points: [
        { category: 'q1', value: 12, label: 'Q1' },
        { category: 'q2', value: 18, label: 'Q2' },
        { category: 'q3', value: 24, label: 'Q3' },
      ],
    }],
  },
  options: { title: 'Revenue', unit: 'M' },
});

document.body.append(chart.element);
```

Series ids keep their colour slot and pattern fallback across updates. Every multi-point chart renders a native data table and a single-tab-stop keyboard explorer that emits `pointfocus` and `pointactivate`.

Update data or options in place with `chart.update({ data, options })`, or switch chart types by creating a new chart with another type value.

## Custom element

Pass only the chart types your page uses to `defineChart`, and import `material-addons/elements/css/chart` for the shadow stylesheet.

<!-- example: run, shows "Element revenue" -->
```javascript
import 'material/styles';
import 'material-addons/elements/css/chart';
import { chartBar, chartLine } from 'material-addons/components/chart';
import { defineChart } from 'material-addons/elements/chart';

defineChart({ types: [chartBar, chartLine] });

const el = document.createElement('m-chart');
el.setAttribute('type', 'bar');
el.setAttribute('title', 'Element revenue');
el.setAttribute('unit', 'M');
el.data = {
  categories: ['q1', 'q2'],
  series: [{ id: 'north', label: 'North', points: [{ category: 'q1', value: 12 }, { category: 'q2', value: 18 }] }],
};
document.body.append(el);
```

Changing the `type` attribute rebuilds the inner chart from the current data and options. Using an unregistered type throws an error naming the fix.

## Migrating from the seven chart add-ons

| Before | After |
| --- | --- |
| Bar chart factory, element and shadow CSS | `createChart` with `chartBar`, `defineChart` (`type="bar"`), `material-addons/elements/css/chart` |
| Line chart factory, element and shadow CSS | `createChart` with `chartLine`, `defineChart` (`type="line"`), `material-addons/elements/css/chart` |
| Scatter chart factory, element and shadow CSS | `createChart` with `chartScatter`, `defineChart` (`type="scatter"`), `material-addons/elements/css/chart` |
| Pie chart factory, element and shadow CSS | `createChart` with `chartPie`, `defineChart` (`type="pie"`), `material-addons/elements/css/chart` |
| Radar chart factory, element and shadow CSS | `createChart` with `chartRadar`, `defineChart` (`type="radar"`), `material-addons/elements/css/chart` |
| Sparkline factory, element and shadow CSS | `createChart` with `chartSparkline`, `defineChart` (`type="sparkline"`), `material-addons/elements/css/chart` |
| Gauge factory, element and shadow CSS | `createChart` with `chartGauge`, `defineChart` (`type="gauge"`), `material-addons/elements/css/chart` |
| Shared chart toolkit subpath | Internal to `material-addons/components/chart` |
