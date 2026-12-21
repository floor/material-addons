# Alert

An inline callout for status notices, warnings and validation summaries. The four severities are info, success, warning and error: the first two use `role="status"` and the last two use `role="alert"`. The visual variants are tonal, outlined and filled.

<!-- example: run, shows "Update available" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createAlert } from 'material-addons/components/alert';

const alert = createAlert({
  severity: 'info',
  variant: 'tonal',
  label: 'Update available',
  supportingText: 'Restart to apply the new release.',
  action: 'Restart',
  dismissible: true,
});
document.body.append(alert.element);
```

Clicking the action button emits `action`. Clicking the close button or calling `dismiss()` runs a cancellable `beforedismiss` before hiding the callout; it then emits `dismiss`, and `show()` reveals the callout again. Set `noIcon: true` to omit the severity icon.

<!-- example: fragment -->
```html
<m-alert severity="error" variant="outlined" label="Submission failed" dismissible>
  Please check the highlighted fields before continuing.
</m-alert>
```

<!-- example: fragment -->
```javascript
import 'material-addons/elements/css/alert';
import { defineAlert } from 'material-addons/elements/alert';

defineAlert();
```

| Framework | Import | Component | Events |
| --- | --- | --- | --- |
| React | `material-addons/react` | `Alert` | `onAction`, `onBeforedismiss`, `onDismiss` |
| Vue | `material-addons/vue` | `MAlert` | `@action`, `@beforedismiss`, `@dismiss` |
| Svelte 5 | `material-addons/svelte` | `Alert` | `onaction`, `onbeforedismiss`, `ondismiss` |
| Solid | `material-addons/solid` | `Alert` | `onAction`, `onBeforedismiss`, `onDismiss` |

The adapters register `<m-alert>` and its shadow styles on the client. Each entry exports `AlertElementEventMap`.

## Size

Measured as standalone minified ESM bundles, gzipped, with `material` external; the element bundle keeps the factory external. `scripts/alert-size.mjs` prints the rows.

| Artifact | Measured | Target |
| --- | --- | --- |
| `createAlert` | 3.6 KB | 1.8 KB |
| `<m-alert>` | 1.1 KB | 0.9 KB |
| The compiled stylesheet | 1.5 KB | 1.1 KB |
