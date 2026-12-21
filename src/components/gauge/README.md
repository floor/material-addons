# Gauge

`createGauge` draws one reading on an explicit bounds scale: a value arc over a track, with the value, unit, range and any thresholds printed as visible text. The value uses the primary role and the track a surface-container role, both resolved from the inherited theme, and the reading is clamped to the bounds. The chart is not interactive, so updates emit nothing.

<!-- example: fragment -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createGauge } from 'material-addons/components/gauge';

const chart = createGauge({
  data: { value: 42 },
  options: {
    min: 0,
    max: 100,
    unit: 'kg',
    title: 'Storage used',
    thresholds: [60, 80],
  },
});

document.querySelector('#chart').append(chart.element);
```

`update({ data, options })` replaces the reading and patches supplied options; `destroy` releases the observer and owned nodes.

The `<m-gauge>` element takes the data and options as properties, and these display settings as attributes: value, min, max, unit, title, summary, height, aria-label and thresholds (comma-separated). It is not interactive and emits no events.
