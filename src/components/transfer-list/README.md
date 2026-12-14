## Transfer list

Move keyed items between two labeled panes. Each pane is a Material core multi-select list, and the move controls between them are native buttons. Membership is controlled by the caller. A move control emits a `change` event with the keyed move and the next source and target snapshots. Only `update` or `setData` commits those snapshots to the component.

Material Design 3 has no dedicated Transfer list component, so this transfer list makes no component-level conformance claim. It is an original composition that reuses the core multi-select list rows and semantics with the general Material colour, shape and type tokens.

<!-- example: run, shows "Available" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createTransferList } from 'material-addons/components/transfer-list';

const transfer = createTransferList({
  data: {
    source: [
      { id: 'name', label: 'Name' },
      { id: 'email', label: 'Email', supportingText: 'Contact address' },
      { id: 'phone', label: 'Phone', disabled: true },
    ],
    target: [{ id: 'team', label: 'Team' }],
  },
  options: { sourceLabel: 'Available', targetLabel: 'Selected', ariaLabel: 'Displayed fields' },
});

transfer.on('change', (change) => {
  transfer.update({ data: { source: change.source, target: change.target } });
});

document.body.append(transfer.element);
```

Selection in each pane is local and keyed by item id. Activating a row toggles its selection; the move controls are enabled when the direction's pane has an enabled selection.

Moved items append to their destination in their source pane's order, while untouched items keep their order. If the caller ignores the `change` event, data, selection and focus stay as they were.

`getSelection` and `setSelection` read and write a pane's selection quietly; `setSelection` ignores missing or disabled ids. `update({ data, options })` replaces the panes and patches supplied options; it emits no events.

The `<m-transfer-list>` element takes the data and options as properties, and the source-label, target-label, move-to-target-label, move-to-source-label, aria-label, height and disabled display settings as attributes. It emits `change` with the proposal detail.

Empty panes show the core list's "No items" row.
