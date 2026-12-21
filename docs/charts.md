# Charts

| Chart | Factory |
| --- | --- |
| [Chart](../src/components/chart/README.md) | `createChart` |
| [Bar chart](../src/components/bar-chart/README.md) | `createBarChart` |
| [Line and area chart](../src/components/line-chart/README.md) | `createLineChart` |
| [Pie and doughnut chart](../src/components/pie-chart/README.md) | `createPieChart` |
| [Radar chart](../src/components/radar-chart/README.md) | `createRadarChart` |
| [Scatter chart](../src/components/scatter-chart/README.md) | `createScatterChart` |
| [Sparkline](../src/components/sparkline/README.md) | `createSparkline` |
| [Gauge](../src/components/gauge/README.md) | `createGauge` |

## The shared core

The shared chart core is the base the chart components will assemble. It supplies theme-derived series styling, inline SVG rendering with responsive scales, the accessible text alternative and point navigation, so a first chart import pays this cost once.

Series ids take colour slots in first-seen order: primary, secondary and tertiary, then the same order again with a distinguishable dash, marker shape or hatch. Bind each series to its marks, legend sample and table column so the three never disagree.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createSeriesStyles, createLegend } from 'material-addons/charts';

const series = [{ id: 'north', label: 'North' }, { id: 'south', label: 'South' }];
const label = Object.fromEntries(series.map((item) => [item.id, item.label]));
const styles = createSeriesStyles(series);
const legend = createLegend(styles, { label: (style) => label[style.id] ?? style.id });

document.querySelector('#chart').append(legend.element);
```

The core provides band, linear and time scales for position and a radial scale for pie, gauge and radar geometry, an inline SVG plot surface that follows its container, a native data table, a polite live status, a point explorer on a single tab stop, and a contrast guard that adds a definition stroke when a role colour misses 3:1 against the plot surface.
