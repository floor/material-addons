# Colour picker

<!-- example: run, shows "#6750a4" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createColorPicker } from 'material-addons';

const picker = createColorPicker({
  value: '#6750a4',
  swatches: ['#6750a4', '#625b71', '#7d5260', '#b3261e'],
});

const chosen = document.createElement('p');
chosen.textContent = picker.getValue();
picker.on('change', (color) => { chosen.textContent = String(color); });

document.body.append(picker.element, chosen);
```

Variants, sizes, opacity and the eyedropper: [md3.io/docs/components/colorpicker](https://md3.io/docs/components/colorpicker/).

The colour conversions the picker uses are exported too:

<!-- example: run, shows "#ff0080" -->
```javascript
import { hsvToRgb, rgbToHsv, rgbToHex, hexToRgb, normalizeHex, getContrastColor } from 'material-addons';

const results = [
  hsvToRgb(330, 100, 100),      // { r: 255, g: 0, b: 128 }
  rgbToHsv(255, 0, 128),        // { h: 330, s: 100, v: 100 }
  rgbToHex(255, 0, 128),        // '#ff0080'
  hexToRgb('#ff0080'),          // { r: 255, g: 0, b: 128 }
  normalizeHex('f00'),          // '#ff0000'
  getContrastColor('#ffffff'),  // '#000000'
];

document.body.append(...results.map((result) => {
  const line = document.createElement('p');
  line.textContent = typeof result === 'string' ? result : JSON.stringify(result);
  return line;
}));
```
