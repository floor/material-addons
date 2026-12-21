## Chart

One chart component with seven tree-shakeable chart types: `chartBar`, `chartLine`, `chartScatter`, `chartPie`, `chartRadar`, `chartSparkline` and `chartGauge`.

### Factory

```ts
import { createChart, chartBar } from "material-addons/components/chart";

const chart = createChart({
  type: chartBar,
  data: {
    categories: ["q1", "q2", "q3"],
    series: [{ id: "north", label: "North", points: [{ category: "q1", value: 12 }, { category: "q2", value: 18 }, { category: "q3", value: 24 }] }],
  },
  options: { title: "Revenue", unit: "M" },
  on: {
    pointactivate: (detail) => console.log(detail.id, detail.value),
  },
});

document.body.append(chart.element);
chart.update({ options: { stacked: true } });
```

Pass the chart type by value (`chartBar`, `chartLine`, `chartScatter`, `chartPie`, `chartRadar`, `chartSparkline` or `chartGauge`). Unused types stay out of your bundle.

### Custom element

```ts
import "material-addons/elements/css/chart";
import { defineChart } from "material-addons/elements/chart";
import { chartBar, chartLine } from "material-addons/components/chart";

defineChart({ types: [chartBar, chartLine] });
```

```html
<m-chart type="bar" title="Revenue" unit="M"></m-chart>
```

Pass only the chart types your page uses to `defineChart({ types })`. Changing the `type` attribute rebuilds the inner chart from the element's current `data` and `options`. Passing an unregistered `type` throws an error naming the fix; calling `defineChart` a second time on the same tag with a different type list also throws (use `prefix` to define a second tag).

### Migrating from the seven separate chart add-ons

| Before | After |
|---|---|
| `createBarChart(config)` from `material-addons/components/bar-chart` | `createChart({ type: chartBar, ...config })` from `material-addons/components/chart` |
| `defineBarChart()` and `<m-bar-chart>` from `material-addons/elements/bar-chart` | `defineChart({ types: [chartBar] })` and `<m-chart type="bar">` from `material-addons/elements/chart` |
| `material-addons/elements/css/bar-chart` | `material-addons/elements/css/chart` |
| `createLineChart(config)` / `defineLineChart()` / `elements/css/line-chart` | `createChart({ type: chartLine, ...config })` / `defineChart({ types: [chartLine] })` (`type="line"`) / `elements/css/chart` |
| `createScatterChart(config)` / `defineScatterChart()` / `elements/css/scatter-chart` | `createChart({ type: chartScatter, ...config })` / `defineChart({ types: [chartScatter] })` (`type="scatter"`) / `elements/css/chart` |
| `createPieChart(config)` / `definePieChart()` / `elements/css/pie-chart` | `createChart({ type: chartPie, ...config })` / `defineChart({ types: [chartPie] })` (`type="pie"`) / `elements/css/chart` |
| `createRadarChart(config)` / `defineRadarChart()` / `elements/css/radar-chart` | `createChart({ type: chartRadar, ...config })` / `defineChart({ types: [chartRadar] })` (`type="radar"`) / `elements/css/chart` |
| `createSparkline(config)` / `defineSparkline()` / `elements/css/sparkline` | `createChart({ type: chartSparkline, ...config })` / `defineChart({ types: [chartSparkline] })` (`type="sparkline"`) / `elements/css/chart` |
| `createGauge(config)` / `defineGauge()` / `elements/css/gauge` | `createChart({ type: chartGauge, ...config })` / `defineChart({ types: [chartGauge] })` (`type="gauge"`) / `elements/css/chart` |
| `material-addons/charts` | Internal to `material-addons/components/chart` |
