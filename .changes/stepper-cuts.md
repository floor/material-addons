Section: Breaking changes

**Stepper cuts (PR 1 of stepper rebuild).** Remove redundant display modes, measured label compaction, bottom header placement, the editable pencil glyph, sugar methods and vertical `aria-expanded` from `createStepper`, `<m-stepper>` and the framework adapters.

| Removed | Use instead |
|---|---|
| `display: "count"` and `display: "dots"` (and `STEPPER_DISPLAYS.COUNT`, `STEPPER_DISPLAYS.DOTS`) | `display: "labels"` or `display: "progress"` (replaced by `compact: stepperProgress` in a follow-up PR) |
| Measured label compaction (`mtrl-stepper--compact-labels`, `--compact-icons`, `--compact-dots`) | `orientation: "auto"`, `labelPlacement: "bottom"` or compact progress mode |
| `headerPlacement` option, `header-placement` attribute, `StepperHeaderPlacement`, `STEPPER_HEADER_PLACEMENTS` | none: headers always sit above the panel to match DOM and Tab order |
| `icons.edit` and `STEPPER_ICONS.EDIT` (editable-completed pencil glyph) | `icons.check` / `STEPPER_ICONS.CHECK`: completed steps always show the check glyph |
| `completeStep(target, completed)` | `setStepState(target, { completed })` |
| `addStep(step, index)` and `removeStep(target)` | `setSteps(nextSteps)` |
| `getActiveStep()` and `getActiveIndex()` | `getStep(getValue())` and `getSteps().findIndex((s) => s.active)` |
| `getHeaderElement(target)` and `getPanelElement(target)` | `content` render callback receives the panel element |
| `aria-expanded` on vertical step headers | `aria-current="step"` on the active header |
