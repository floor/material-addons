Section: Breaking changes

**Unified chart component.** Fold the seven separate chart add-ons (bar, line, scatter, pie, radar, sparkline and gauge) into one tree-shakeable `createChart({ type, ... })` component (`material-addons/components/chart`), one `<m-chart>` custom element (`material-addons/elements/chart` via `defineChart({ types })`), and one shadow stylesheet (`material-addons/elements/css/chart`). Breaking change, with no aliases: remove the seven separate chart component folders, element modules, shadow stylesheets and the `material-addons/charts` toolkit subpath.

| Today | After |
|---|---|
| `createBarChart(config)` from `material-addons/components/bar-chart` | `createChart({ type: chartBar, ...config })` from `material-addons/components/chart` |
| `defineBarChart()` from `material-addons/elements/bar-chart` and `<m-bar-chart>` | `defineChart({ types: [chartBar] })` from `material-addons/elements/chart` and `<m-chart type="bar">` |
| `material-addons/elements/css/bar-chart` | `material-addons/elements/css/chart` |
| `createLineChart(config)` from `material-addons/components/line-chart` | `createChart({ type: chartLine, ...config })` from `material-addons/components/chart` |
| `defineLineChart()` from `material-addons/elements/line-chart` and `<m-line-chart>` | `defineChart({ types: [chartLine] })` from `material-addons/elements/chart` and `<m-chart type="line">` |
| `material-addons/elements/css/line-chart` | `material-addons/elements/css/chart` |
| `createScatterChart(config)` from `material-addons/components/scatter-chart` | `createChart({ type: chartScatter, ...config })` from `material-addons/components/chart` |
| `defineScatterChart()` from `material-addons/elements/scatter-chart` and `<m-scatter-chart>` | `defineChart({ types: [chartScatter] })` from `material-addons/elements/chart` and `<m-chart type="scatter">` |
| `material-addons/elements/css/scatter-chart` | `material-addons/elements/css/chart` |
| `createPieChart(config)` from `material-addons/components/pie-chart` | `createChart({ type: chartPie, ...config })` from `material-addons/components/chart` |
| `definePieChart()` from `material-addons/elements/pie-chart` and `<m-pie-chart>` | `defineChart({ types: [chartPie] })` from `material-addons/elements/chart` and `<m-chart type="pie">` |
| `material-addons/elements/css/pie-chart` | `material-addons/elements/css/chart` |
| `createRadarChart(config)` from `material-addons/components/radar-chart` | `createChart({ type: chartRadar, ...config })` from `material-addons/components/chart` |
| `defineRadarChart()` from `material-addons/elements/radar-chart` and `<m-radar-chart>` | `defineChart({ types: [chartRadar] })` from `material-addons/elements/chart` and `<m-chart type="radar">` |
| `material-addons/elements/css/radar-chart` | `material-addons/elements/css/chart` |
| `createSparkline(config)` from `material-addons/components/sparkline` | `createChart({ type: chartSparkline, ...config })` from `material-addons/components/chart` |
| `defineSparkline()` from `material-addons/elements/sparkline` and `<m-sparkline>` | `defineChart({ types: [chartSparkline] })` from `material-addons/elements/chart` and `<m-chart type="sparkline">` |
| `material-addons/elements/css/sparkline` | `material-addons/elements/css/chart` |
| `createGauge(config)` from `material-addons/components/gauge` | `createChart({ type: chartGauge, ...config })` from `material-addons/components/chart` |
| `defineGauge()` from `material-addons/elements/gauge` and `<m-gauge>` | `defineChart({ types: [chartGauge] })` from `material-addons/elements/chart` and `<m-chart type="gauge">` |
| `material-addons/elements/css/gauge` | `material-addons/elements/css/chart` |
| `material-addons/charts` | none: the shared toolkit becomes internal to `material-addons/components/chart` |

On `<m-chart>`, removing any observed attribute now restores the type's default (equivalent to never setting it); in particular, removing `x-scale` on `<m-chart type="line">` returns to inferred scaling (whereas 3.3.0 `<m-line-chart>` kept the previous scale).
