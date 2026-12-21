# Stepper

A stepper is an ordered list of steps and one panel at a time. Each step has a value, a label and optional supporting text; its content is what the panel shows. A move validates the step it leaves, and a listener can veto it.

<!-- example: run, shows "Account details" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createStepper } from 'material-addons';

const stepper = createStepper({
  steps: [
    { value: 'account', label: 'Account details', supportingText: 'Name and email', content: 'Your name and email.' },
    { value: 'address', label: 'Shipping address', optional: true, content: 'Where it goes.' },
    { value: 'review', label: 'Review and submit', content: 'All set.' },
  ],
  linear: true,
});
document.body.append(stepper.element);
```

`next()` runs the leaving step's validation, marks it completed and shows the following panel. Going back never marks a step. With `linear: true` a forward jump needs every step before the target completed or optional; `validateOnForward` alone runs the validation on a free stepper.

A validator returns a boolean, an object with `valid` and `supportingText`, or a promise of either. Every form and standalone control in the panel is checked first, with `reportValidity()` unless the option is off. While a promise settles the step is busy and a second move is ignored.

| Call | Meaning |
|------|---------|
| `next()`, `prev()` | The neighbouring enabled step |
| `goTo(value)`, `setValue(value)` | The step with that value |
| `validate(value)` | Run the pipeline without moving |
| `reset()` | Clear completion, reset the panel forms, first step |
| `setStepState(value, patch)`, `completeStep(value)`, `setError(value, flag, text)` | Change a step's state |

Before a move the factory emits a cancellable `beforechange`. After it, `change` and, on the last step, `complete`.

Each callback named after an event takes its payload; the table lists them all.

| Event | When | Cancellable |
|-------|------|-------------|
| `beforechange` | Before the active step changes | Yes, `preventDefault()` |
| `change` | After it changed | No |
| `complete` | The last step is reached | No |
| `error` | A validation stage failed | No |
| `reset` | `reset()` ran | No |
| `orientationchange` | An auto layout switched | No |

## Compact displays

A stepper can show less of each step. `display` picks how much, and defaults to `labels`.

| Value | Shows |
|-------|-------|
| `labels` | Every step's label and indicator, as above |
| `count` | One line, "Step 2 of 4: Shipping address" |
| `dots` | Dots only; the headers stay clickable and keep their names |
| `progress` | A determinate progress bar and the same line as `count` |

`count` and `progress` replace the header list with a read-only status line, so the panel's action buttons move the user; `dots` keeps the headers interactive. The polite live region announces every change in all four modes.

## The element

`<m-stepper>` with one `<m-step>` per step is the same component as a custom element. Its children stay in the light DOM and become the panel's content through a slot, so a form inside a step is an ordinary form.

<!-- example: fragment -->
```html
<m-stepper linear value="account">
  <m-step value="account" label="Account details">
    <form><input required></form>
    <div slot="actions"><button data-stepper-next>Continue</button></div>
  </m-step>
  <m-step value="address" label="Shipping address" no-edit></m-step>
</m-stepper>
```

Import the shadow stylesheet first, then define the elements:

<!-- example: fragment -->
```javascript
import 'material-addons/elements/css/stepper';
import { defineStepper } from 'material-addons/elements';

defineStepper();
```

The element takes the factory's options as attributes:

| Attribute | Values |
|-----------|--------|
| `value` | A step's value; the live model |
| `orientation` | `horizontal`, `vertical` or `auto` |
| `auto-breakpoint` | A width in pixels, `600` by default |
| `linear` | Present for linear progression |
| `label-placement` | `end` or `bottom` |
| `header-placement` | `top` or `bottom` |
| `no-report-validity` | Present to skip `reportValidity()` |
| `optional-supporting-text` | The caption for optional steps |
| `aria-label` | The group label, `Progress` by default |
| `display` | `labels`, `count`, `dots` or `progress` |
| `disabled` | Present to disable the whole stepper |

A `<m-step>` declares one step:

| Attribute | Meaning |
|-----------|---------|
| `value` | The identifier `goTo()` and the model use |
| `label` | The step title |
| `supporting-text` | A hint under the label |
| `icon` | The indicator's glyph |
| `completed`, `error`, `optional`, `disabled` | The step's state |
| `no-edit` | Present to bar returning once completed |

## Framework adapters

Install the framework you use. The factory and custom element imports work without a framework dependency.

| Framework | Import | Components | Two-way state |
| --- | --- | --- | --- |
| React | `material-addons/react` | `Stepper`, `Step` | `value` and `onChange` |
| Vue | `material-addons/vue` | `MStepper`, `MStep` | `v-model` or `v-model:value` |
| Svelte 5 | `material-addons/svelte` | `Stepper`, `Step` | `bind:value` |
| Solid | `material-addons/solid` | `Stepper`, `Step` | `value` and `onChange` |

The adapters load the shadow styles and register both tags when mounted. They pass the same typed custom events as the elements. Call `preventDefault()` on the before-change event to veto navigation.

| Event API | Before change | Validation failed |
| --- | --- | --- |
| React and Solid callbacks | `onBeforechange` | `onValidationerror` |
| Vue listeners | `@beforechange` | `@validationerror` |
| Svelte callbacks | `onbeforechange` | `onvalidationerror` |

## Size

Measured as standalone minified ESM bundles, gzipped, with `material` external; the element's bundle also has the factory external. `scripts/stepper-size.mjs` prints the row.

| Artifact | Measured | Target |
|----------|----------|--------|
| `createStepper` | 7.1 KB | 2.2 KB |
| `<m-stepper>` and `<m-step>` | 1.5 KB | 0.7 KB |
| The compiled stylesheet | 1.7 KB | 1.4 KB |

The targets were estimates made before the implementation, and all three rows
exceed them; the row records what was measured, not what was hoped for.

Where the factory's bytes go, in source: the navigation, validation and
action handling is 21 KB and the renderer 13 KB; the rest is 15 KB between
them.

The renderer builds fifteen parts and their ARIA state. The navigation runs
the three validation stages and the completion rules.

The element is 10.7 KB of source for ten attributes and the declaration
class. The sheet is 8.6 KB minified for the token set, the layout blocks and the four
displays.
