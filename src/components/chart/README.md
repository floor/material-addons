# Chart

One chart component driven by a tree-shakeable chart type value. Import `createChart` with `chartBar` to draw grouped, stacked or horizontal bar charts; unused chart types stay out of your bundle.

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

Update data or options in place with `chart.update({ data, options })`. Listen for keyboard or pointer selection with `pointfocus` and `pointactivate`.
