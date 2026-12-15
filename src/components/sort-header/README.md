## Sort header

Add a Sort header to a semantic table. The `th` carries the sort state and
the Material button requests a direction. The application orders the rows.

<!-- example: run, shows "Sortable inventory" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createSortHeader } from 'material-addons/components/sort-header';
import { createTable } from 'material-addons/components/table';

const rows = [{ item: 'Lamp', stock: 12 }, { item: 'Chair', stock: 4 }];
const table = createTable({
  caption: 'Sortable inventory',
  columns: [
    { label: 'Item', cell: row => row.item },
    { label: 'Stock', cell: row => row.stock },
  ],
  rows,
});

const stock = createSortHeader({
  label: 'Stock',
  onSort(direction) {
    const ordered = [...rows].sort((a, b) => direction === 'ascending'
      ? a.stock - b.stock : b.stock - a.stock);
    const body = table.tBodies[0];
    body.replaceChildren();
    for (const { item, stock } of ordered) {
      const row = body.insertRow();
      row.insertCell().textContent = item;
      row.insertCell().textContent = String(stock);
    }
    stock.setDirection(direction);
  },
});
table.tHead.rows[0].cells[1].replaceWith(stock.element);
document.body.append(table);
```

A click, Enter, or Space requests ascending order from an unsorted or
descending header and descending order from an ascending header. Call
`setDirection(direction)` after applying the sort. Pass `null` to clear the
state and remove the `aria-sort` attribute. For tables with multiple sortable
headers, clear the former header whenever the user sorts another column.

The Sort header uses native table semantics and the Material Button and its
Icon API. Call `destroy()` to remove the header and release its listeners.
