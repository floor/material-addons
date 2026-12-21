# material-addons

More components for [material](https://github.com/floor/material), the Material Design 3 library for the web: the ones Material 3 has no component for, built from material's own parts and tokens.

**[Docs and live playgrounds](https://md3.io/addons/)** · **[Changelog](https://github.com/floor/material-addons/blob/main/CHANGELOG.md)** · **[material](https://github.com/floor/material)**

[![npm version](https://img.shields.io/npm/v/material-addons.svg)](https://www.npmjs.com/package/material-addons)
[![CI](https://github.com/floor/material-addons/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/floor/material-addons/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/material-addons.svg?cacheSeconds=86400)](https://github.com/floor/material-addons/blob/main/LICENSE)

## Install

<!-- install -->
```bash
npm install material-addons material
```

This package's peer range is `material` `^3.20.1`.
<!-- /install -->

<!-- example: run, shows "Save" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createForm } from 'material-addons';
import { createTextField, createSwitch, createButton } from 'material';

const form = createForm({
  layout: [
    [createTextField, 'info.name', { label: 'Name' }],
    [createSwitch, 'info.newsletter', { label: 'Newsletter' }],
    [createButton, 'submit', { text: 'Save', variant: 'filled' }],
  ],
  data: { name: 'Ada', newsletter: true },
  onSubmit: async (data) => console.log('Saved', data),
  container: document.body,
});
```

The package is ESM only and the examples import stylesheets, so run them through a bundler such as Vite.

## Components

| Component | Factory | What it does |
| --- | --- | --- |
| [Virtual list](https://github.com/floor/material-addons/blob/main/src/components/virtual-list/README.md) | `createVirtualList` | A Material list that stays fast with very long data |
| [Accordion](https://github.com/floor/material-addons/blob/main/src/components/accordion/README.md) | `createAccordion` | Sections that open and close, with rich rows |
| [Avatar](https://github.com/floor/material-addons/blob/main/src/components/avatar/README.md) | `createAvatar` | A person or team as a picture, initials or an icon |
| [Form](https://github.com/floor/material-addons/blob/main/src/components/form/README.md) | `createForm` | Fields from a layout, with their data, changes and validation |
| [Charts](https://github.com/floor/material-addons/blob/main/docs/charts.md) | `createBarChart`, `createLineChart`, `createPieChart`, `createRadarChart`, `createScatterChart`, `createSparkline`, `createGauge` | Accessible SVG charts in the theme's colours |
| [Stepper](https://github.com/floor/material-addons/blob/main/src/components/stepper/README.md) | `createStepper` | Steps in order, one panel at a time |
| [Colour picker](https://github.com/floor/material-addons/blob/main/src/components/colorpicker/README.md) | `createColorPicker` | Inline, as a dropdown or as a dialog |

### In progress

These work and ship in the package. Their look and API can still change.

| Group | Components |
| --- | --- |
| Input | [Number field](https://github.com/floor/material-addons/blob/main/src/components/number-field/README.md), [OTP field](https://github.com/floor/material-addons/blob/main/src/components/otp-field/README.md), [Date-time picker](https://github.com/floor/material-addons/blob/main/src/components/date-time-picker/README.md), [Duration picker](https://github.com/floor/material-addons/blob/main/src/components/duration-picker/README.md), [Rating](https://github.com/floor/material-addons/blob/main/src/components/rating/README.md), [Checkbox group](https://github.com/floor/material-addons/blob/main/src/components/checkbox-group/README.md), [Fieldset](https://github.com/floor/material-addons/blob/main/src/components/fieldset/README.md) |
| Navigation | [Navigation tabs](https://github.com/floor/material-addons/blob/main/src/components/navigation-tabs/README.md), [Breadcrumb](https://github.com/floor/material-addons/blob/main/src/components/breadcrumb/README.md), [Paginator](https://github.com/floor/material-addons/blob/main/src/components/paginator/README.md) |
| Display | [Alert](https://github.com/floor/material-addons/blob/main/src/components/alert/README.md), [Skeleton](https://github.com/floor/material-addons/blob/main/src/components/skeleton/README.md), [Avatar group](https://github.com/floor/material-addons/blob/main/src/components/avatar-group/README.md), [Timeline](https://github.com/floor/material-addons/blob/main/src/components/timeline/README.md), [Event calendar](https://github.com/floor/material-addons/blob/main/src/components/event-calendar/README.md) |
| Overlay | [Popover](https://github.com/floor/material-addons/blob/main/src/components/popover/README.md), [Preview card](https://github.com/floor/material-addons/blob/main/src/components/preview-card/README.md) |

## Use it your way

- **Factories.** Every component has one, such as `createStepper`. It returns an element to append and a `destroy()` method.
- **Web components.** Many also come as a custom element, such as `<m-stepper>`, from `material-addons/elements/stepper`.
- **Frameworks.** Some have a component for React in `material-addons/react`. Vue, Svelte 5 and Solid have the same ones, each under its own name.

Import the factories from `material-addons`. The accordion has only its own path, `material-addons/components/accordion`. Each component's page shows its imports and what it offers.

Two tools come with the package: a [layout builder](https://github.com/floor/material-addons/blob/main/docs/layout.md), and [gestures](https://github.com/floor/material-addons/blob/main/docs/gestures.md) for touch and mouse.

## Upgrading

What each release changed is in the [changelog](https://github.com/floor/material-addons/blob/main/CHANGELOG.md). Up to 0.9.x the package was called `mtrl-addons`: install `material-addons` beside `material`, and change the name in every import.

## Contributing

Report bugs and ideas in [Issues](https://github.com/floor/material-addons/issues). The setup, commands and conventions are in the [development guide](https://github.com/floor/material-addons/blob/main/docs/development.md).

## License

MIT, see [LICENSE](https://github.com/floor/material-addons/blob/main/LICENSE).
