import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { releasePack } from "./release-pack.mjs";

// Recorded before the first commit on this branch, from
// `fnm exec --using=22 -- npm pack --dry-run --json` after a production build.
const EXPECTED_PATHS = [
  "dist/components/menubar/index.d.ts",
  "dist/components/menubar/index.mjs",
  "dist/components/menubar/menubar.d.ts",
  "src/styles/components/_menubar.scss",
  "dist/components/navigation-menu/index.d.ts",
  "dist/components/navigation-menu/index.mjs",
  "dist/components/navigation-menu/navigation-menu.d.ts",
  "src/styles/components/_navigation-menu.scss",
  "dist/components/fieldset/fieldset.d.ts",
  "dist/components/fieldset/index.d.ts",
  "dist/components/fieldset/index.mjs",
  "src/styles/components/_fieldset.scss",
  "dist/components/otp-field/index.d.ts",
  "dist/components/otp-field/index.mjs",
  "dist/components/otp-field/otp-field.d.ts",
  "src/styles/components/_otp-field.scss",
  "dist/components/field-wrapper/field-wrapper.d.ts",
  "dist/components/field-wrapper/index.d.ts",
  "dist/components/field-wrapper/index.mjs",
  "src/styles/components/_field-wrapper.scss",
  "dist/components/table/index.d.ts",
  "dist/components/table/index.mjs",
  "dist/components/table/table.d.ts",
  "src/styles/components/_table.scss",
  "dist/components/popover/index.d.ts",
  "dist/components/popover/index.mjs",
  "dist/components/popover/popover.d.ts",
  "src/styles/components/_popover.scss",
  "dist/components/checkbox-group/checkbox-group.d.ts",
  "dist/components/checkbox-group/index.d.ts",
  "dist/components/checkbox-group/index.mjs",
  "src/styles/components/_checkbox-group.scss",
  "dist/components/context-menu/context-menu.d.ts",
  "dist/components/context-menu/index.d.ts",
  "dist/components/context-menu/index.mjs",
  "src/styles/components/_context-menu.scss",
  "dist/components/number-field/index.d.ts",
  "dist/components/number-field/index.mjs",
  "dist/components/number-field/number-field.d.ts",
  "src/styles/components/_number-field.scss",
  "dist/adapters/navigation-tabs/contract.d.ts",
  "dist/adapters/navigation-tabs/react.d.ts",
  "dist/adapters/navigation-tabs/solid.d.ts",
  "dist/adapters/navigation-tabs/svelte.d.ts",
  "dist/adapters/navigation-tabs/vue.d.ts",
  "dist/components/navigation-tabs/config.d.ts",
  "dist/components/navigation-tabs/constants.d.ts",
  "dist/components/navigation-tabs/index.d.ts",
  "dist/components/navigation-tabs/navigation-tabs.d.ts",
  "dist/components/navigation-tabs/render.d.ts",
  "dist/components/navigation-tabs/types.d.ts",
  "dist/components/navigation-tabs/index.mjs",
  "dist/elements/navigation-tabs.d.ts",
  "dist/elements/navigation-tabs.mjs",
  "dist/elements/css/navigation-tabs.css",
  "dist/elements/css/navigation-tabs.d.ts",
  "dist/elements/css/navigation-tabs.js",
  "dist/svelte/NavigationTabs.svelte",
  "dist/svelte/NavigationTabs.svelte.d.ts",
  "dist/svelte/navigation-tabs-runtime.mjs",
  "src/styles/components/_navigation-tabs.scss",
  "src/styles/elements/_navigation-tabs.scss",
  "dist/adapters/alert/contract.d.ts",
  "dist/adapters/alert/react.d.ts",
  "dist/adapters/alert/solid.d.ts",
  "dist/adapters/alert/svelte.d.ts",
  "dist/adapters/alert/vue.d.ts",
  "dist/components/alert/alert.d.ts",
  "dist/components/alert/config.d.ts",
  "dist/components/alert/constants.d.ts",
  "dist/components/alert/constants.mjs",
  "dist/components/alert/features/withDismiss.d.ts",
  "dist/components/alert/features/withRenderer.d.ts",
  "dist/components/alert/index.d.ts",
  "dist/components/alert/index.mjs",
  "dist/components/alert/types.d.ts",
  "dist/elements/alert.d.ts",
  "dist/elements/alert.mjs",
  "dist/elements/css/alert.css",
  "dist/elements/css/alert.d.ts",
  "dist/elements/css/alert.js",
  "dist/svelte/Alert.svelte",
  "dist/svelte/Alert.svelte.d.ts",
  "dist/svelte/alert-runtime.mjs",
  "src/styles/components/_alert.scss",
  "src/styles/elements/_alert.scss",
  "dist/components/tree/constants.d.ts",
  "dist/components/tree/constants.mjs",
  "dist/components/tree/index.d.ts",
  "dist/components/tree/index.mjs",
  "dist/components/tree/tree.d.ts",
  "dist/components/tree/types.d.ts",
  "dist/components/tree/virtual.d.ts",
  "dist/components/tree/virtual.mjs",
  "dist/elements/css/tree.css",
  "dist/elements/css/tree.d.ts",
  "dist/elements/css/tree.js",
  "dist/elements/tree.d.ts",
  "dist/elements/tree.mjs",
  "src/styles/components/_tree.scss",
  "src/styles/elements/_tree.scss",
  "dist/adapters/skeleton/contract.d.ts",
  "dist/adapters/skeleton/react.d.ts",
  "dist/adapters/skeleton/solid.d.ts",
  "dist/adapters/skeleton/svelte.d.ts",
  "dist/adapters/skeleton/vue.d.ts",
  "dist/svelte/skeleton-runtime.mjs",
  "dist/components/skeleton/constants.d.ts",
  "dist/components/skeleton/constants.mjs",
  "dist/components/skeleton/index.d.ts",
  "dist/components/skeleton/index.mjs",
  "dist/components/skeleton/map.d.ts",
  "dist/components/skeleton/skeleton.d.ts",
  "dist/components/skeleton/types.d.ts",
  "dist/elements/css/skeleton.css",
  "dist/elements/css/skeleton.d.ts",
  "dist/elements/css/skeleton.js",
  "dist/elements/skeleton.d.ts",
  "dist/elements/skeleton.mjs",
  "dist/svelte/Skeleton.svelte",
  "dist/svelte/Skeleton.svelte.d.ts",
  "src/styles/components/_skeleton.scss",
  "LICENSE",
  "README.md",
  "dist/adapters/paginator.d.ts",
  "dist/adapters/paginator/svelte.d.ts",
  "dist/adapters/react-paginator.d.ts",
  "dist/adapters/solid-paginator.d.ts",
  "dist/adapters/vue-paginator.d.ts",
  "dist/components/paginator/api.d.ts",
  "dist/components/paginator/config.d.ts",
  "dist/components/paginator/constants.d.ts",
  "dist/components/paginator/constants.mjs",
  "dist/components/paginator/features/withNavigation.d.ts",
  "dist/components/paginator/features/withNumberedPages.d.ts",
  "dist/components/paginator/features/withPageSize.d.ts",
  "dist/components/paginator/index.d.ts",
  "dist/components/paginator/paginator.d.ts",
  "dist/components/paginator/types.d.ts",
  "dist/components/paginator/index.mjs",
  "dist/components/playground/adapters.d.ts",
  "dist/components/playground/api.d.ts",
  "dist/components/playground/config.d.ts",
  "dist/components/playground/constants.d.ts",
  "dist/components/playground/edit.d.ts",
  "dist/components/playground/features.d.ts",
  "dist/components/playground/fit.d.ts",
  "dist/components/playground/index.d.ts",
  "dist/components/playground/index.mjs",
  "dist/components/playground/layouts.d.ts",
  "dist/components/playground/layouts.mjs",
  "dist/components/playground/playground.css",
  "dist/components/playground/playground.d.ts",
  "dist/components/playground/render.d.ts",
  "dist/components/playground/renderers/layers.d.ts",
  "dist/components/playground/schema.d.ts",
  "dist/components/playground/schema.mjs",
  "dist/components/playground/surface.d.ts",
  "dist/components/playground/types.d.ts",
  "dist/elements/css/paginator.css",
  "dist/elements/css/paginator.d.ts",
  "dist/elements/css/paginator.js",
  "dist/elements/paginator.d.ts",
  "dist/elements/paginator.mjs",
  "dist/svelte/Paginator.svelte",
  "dist/svelte/Paginator.svelte.d.ts",
  "dist/svelte/paginator-runtime.mjs",
  "src/styles/components/_paginator.scss",
  "src/styles/elements/_paginator.scss",
  "dist/adapters/breadcrumb.d.ts",
  "dist/adapters/breadcrumb/svelte.d.ts",
  "dist/adapters/react-breadcrumb.d.ts",
  "dist/adapters/solid-breadcrumb.d.ts",
  "dist/adapters/vue-breadcrumb.d.ts",
  "dist/components/breadcrumb/api.d.ts",
  "dist/components/breadcrumb/breadcrumb.d.ts",
  "dist/components/breadcrumb/config.d.ts",
  "dist/components/breadcrumb/constants.d.ts",
  "dist/components/breadcrumb/constants.mjs",
  "dist/components/breadcrumb/features/withCollapse.d.ts",
  "dist/components/breadcrumb/features/withTrail.d.ts",
  "dist/components/breadcrumb/index.d.ts",
  "dist/components/breadcrumb/index.mjs",
  "dist/components/breadcrumb/types.d.ts",
  "dist/elements/breadcrumb.d.ts",
  "dist/elements/breadcrumb.mjs",
  "dist/elements/css/breadcrumb.css",
  "dist/elements/css/breadcrumb.d.ts",
  "dist/elements/css/breadcrumb.js",
  "dist/svelte/Breadcrumb.svelte",
  "dist/svelte/Breadcrumb.svelte.d.ts",
  "dist/svelte/breadcrumb-runtime.mjs",
  "src/styles/components/_breadcrumb.scss",
  "src/styles/elements/_breadcrumb.scss",
  "dist/adapters/avatar/contract.d.ts",
  "dist/adapters/avatar/react.d.ts",
  "dist/adapters/avatar/solid.d.ts",
  "dist/adapters/avatar/svelte.d.ts",
  "dist/adapters/avatar/vue.d.ts",
  "dist/adapters/rating/contract.d.ts",
  "dist/adapters/rating/react.d.ts",
  "dist/adapters/rating/solid.d.ts",
  "dist/adapters/rating/svelte.d.ts",
  "dist/adapters/rating/vue.d.ts",
  "dist/adapters/expansion-panel.d.ts",
  "dist/adapters/react-expansion.d.ts",
  "dist/adapters/react.d.ts",
  "dist/adapters/solid-expansion.d.ts",
  "dist/adapters/solid.d.ts",
  "dist/adapters/stepper.d.ts",
  "dist/adapters/svelte-expansion.d.ts",
  "dist/adapters/svelte.d.ts",
  "dist/adapters/vue-expansion.d.ts",
  "dist/adapters/vue.d.ts",
  "dist/components/avatar/avatar.d.ts",
  "dist/components/avatar/config.d.ts",
  "dist/components/avatar/constants.d.ts",
  "dist/components/avatar/constants.mjs",
  "dist/components/avatar/features/withBadge.d.ts",
  "dist/components/avatar/features/withRenderer.d.ts",
  "dist/components/avatar/index.d.ts",
  "dist/components/avatar/index.mjs",
  "dist/components/avatar/types.d.ts",
  "dist/components/rating/config.d.ts",
  "dist/components/rating/constants.d.ts",
  "dist/components/rating/constants.mjs",
  "dist/components/rating/features/withForm.d.ts",
  "dist/components/rating/features/withKeyboard.d.ts",
  "dist/components/rating/features/withStars.d.ts",
  "dist/components/rating/index.d.ts",
  "dist/components/rating/index.mjs",
  "dist/components/rating/rating.d.ts",
  "dist/components/rating/types.d.ts",
  "dist/components/bar-chart/bar-chart.d.ts",
  "dist/components/bar-chart/config.d.ts",
  "dist/components/bar-chart/constants.d.ts",
  "dist/components/bar-chart/index.d.ts",
  "dist/components/bar-chart/index.mjs",
  "dist/components/bar-chart/types.d.ts",
  "dist/components/line-chart/config.d.ts",
  "dist/components/line-chart/constants.d.ts",
  "dist/components/line-chart/index.d.ts",
  "dist/components/line-chart/index.mjs",
  "dist/components/line-chart/line-chart.d.ts",
  "dist/components/line-chart/types.d.ts",
  "dist/components/pie-chart/config.d.ts",
  "dist/components/pie-chart/constants.d.ts",
  "dist/components/pie-chart/index.d.ts",
  "dist/components/pie-chart/index.mjs",
  "dist/components/pie-chart/pie-chart.d.ts",
  "dist/components/pie-chart/types.d.ts",
  "dist/components/sparkline/config.d.ts",
  "dist/components/sparkline/constants.d.ts",
  "dist/components/sparkline/index.d.ts",
  "dist/components/sparkline/index.mjs",
  "dist/components/sparkline/sparkline.d.ts",
  "dist/components/sparkline/types.d.ts",
  "dist/components/gauge/config.d.ts",
  "dist/components/gauge/constants.d.ts",
  "dist/components/gauge/gauge.d.ts",
  "dist/components/gauge/index.d.ts",
  "dist/components/gauge/index.mjs",
  "dist/components/gauge/types.d.ts",
  "dist/components/scatter-chart/config.d.ts",
  "dist/components/scatter-chart/constants.d.ts",
  "dist/components/scatter-chart/index.d.ts",
  "dist/components/scatter-chart/index.mjs",
  "dist/components/scatter-chart/scatter-chart.d.ts",
  "dist/components/scatter-chart/types.d.ts",
  "dist/components/radar-chart/config.d.ts",
  "dist/components/radar-chart/constants.d.ts",
  "dist/components/radar-chart/index.d.ts",
  "dist/components/radar-chart/index.mjs",
  "dist/components/radar-chart/radar-chart.d.ts",
  "dist/components/radar-chart/types.d.ts",
  "dist/components/meter/config.d.ts",
  "dist/components/meter/constants.d.ts",
  "dist/components/meter/index.d.ts",
  "dist/components/meter/index.mjs",
  "dist/components/meter/meter.d.ts",
  "dist/components/meter/types.d.ts",
  "dist/components/timeline/config.d.ts",
  "dist/components/timeline/constants.d.ts",
  "dist/components/timeline/index.d.ts",
  "dist/components/timeline/index.mjs",
  "dist/components/timeline/timeline.d.ts",
  "dist/components/timeline/types.d.ts",
  "dist/components/colorpicker/api.d.ts",
  "dist/components/colorpicker/colorpicker.d.ts",
  "dist/components/colorpicker/config.d.ts",
  "dist/components/colorpicker/constants.d.ts",
  "dist/components/colorpicker/constants.mjs",
  "dist/components/colorpicker/features/area.d.ts",
  "dist/components/colorpicker/features/hue.d.ts",
  "dist/components/colorpicker/features/index.d.ts",
  "dist/components/colorpicker/features/input.d.ts",
  "dist/components/colorpicker/features/opacity.d.ts",
  "dist/components/colorpicker/features/pipette.d.ts",
  "dist/components/colorpicker/features/swatches.d.ts",
  "dist/components/colorpicker/features/variant.d.ts",
  "dist/components/colorpicker/index.d.ts",
  "dist/components/colorpicker/types.d.ts",
  "dist/components/colorpicker/utils.d.ts",
  "dist/components/expansion-panel/accordion.d.ts",
  "dist/components/expansion-panel/api.d.ts",
  "dist/components/expansion-panel/config.d.ts",
  "dist/components/expansion-panel/constants.d.ts",
  "dist/components/expansion-panel/constants.mjs",
  "dist/components/expansion-panel/expansion-panel.d.ts",
  "dist/components/expansion-panel/features/withAccordionKeyboard.d.ts",
  "dist/components/expansion-panel/features/withHeader.d.ts",
  "dist/components/expansion-panel/features/withRegion.d.ts",
  "dist/components/expansion-panel/index.d.ts",
  "dist/components/expansion-panel/index.mjs",
  "dist/components/expansion-panel/types.d.ts",
  "dist/components/form/config.d.ts",
  "dist/components/form/constants.d.ts",
  "dist/components/form/constants.mjs",
  "dist/components/form/features/api.d.ts",
  "dist/components/form/features/controller.d.ts",
  "dist/components/form/features/data.d.ts",
  "dist/components/form/features/fields.d.ts",
  "dist/components/form/features/index.d.ts",
  "dist/components/form/features/layout.d.ts",
  "dist/components/form/features/protection.d.ts",
  "dist/components/form/features/submit.d.ts",
  "dist/components/form/form.d.ts",
  "dist/components/form/index.d.ts",
  "dist/components/form/types.d.ts",
  "dist/components/index.d.ts",
  "dist/components/index.mjs",
  "dist/components/data-grid/columns.d.ts",
  "dist/components/data-grid/config.d.ts",
  "dist/components/data-grid/constants.d.ts",
  "dist/components/data-grid/constants.mjs",
  "dist/components/data-grid/data-grid.d.ts",
  "dist/components/data-grid/features/withCellFocus.d.ts",
  "dist/components/data-grid/index.d.ts",
  "dist/components/data-grid/index.mjs",
  "dist/components/data-grid/types.d.ts",
  "dist/components/stepper/api.d.ts",
  "dist/components/stepper/config.d.ts",
  "dist/components/stepper/constants.d.ts",
  "dist/components/stepper/constants.mjs",
  "dist/components/stepper/features/index.d.ts",
  "dist/components/stepper/features/keyboard.d.ts",
  "dist/components/stepper/features/navigation.d.ts",
  "dist/components/stepper/features/orientation.d.ts",
  "dist/components/stepper/features/renderer.d.ts",
  "dist/components/stepper/index.d.ts",
  "dist/components/stepper/index.mjs",
  "dist/components/stepper/stepper.d.ts",
  "dist/components/stepper/types.d.ts",
  "dist/core/compose/features/gestures/index.d.ts",
  "dist/core/compose/features/gestures/longpress.d.ts",
  "dist/core/compose/features/gestures/pan.d.ts",
  "dist/core/compose/features/gestures/pinch.d.ts",
  "dist/core/compose/features/gestures/rotate.d.ts",
  "dist/core/compose/features/gestures/swipe.d.ts",
  "dist/core/compose/features/gestures/tap.d.ts",
  "dist/core/compose/features/index.d.ts",
  "dist/core/compose/index.d.ts",
  "dist/core/gestures/index.d.ts",
  "dist/core/gestures/index.mjs",
  "dist/core/gestures/longpress.d.ts",
  "dist/core/gestures/manager.d.ts",
  "dist/core/gestures/pan.d.ts",
  "dist/core/gestures/pinch.d.ts",
  "dist/core/gestures/rotate.d.ts",
  "dist/core/gestures/swipe.d.ts",
  "dist/core/gestures/tap.d.ts",
  "dist/core/gestures/types.d.ts",
  "dist/core/gestures/utils.d.ts",
  "dist/core/index.d.ts",
  "dist/core/layout/config.d.ts",
  "dist/core/layout/index.d.ts",
  "dist/core/layout/index.mjs",
  "dist/core/layout/jsx.d.ts",
  "dist/core/layout/schema.d.ts",
  "dist/core/layout/types.d.ts",
  "dist/core/charts/a11y.d.ts",
  "dist/core/charts/contrast.d.ts",
  "dist/core/charts/index.d.ts",
  "dist/core/charts/index.mjs",
  "dist/core/charts/legend.d.ts",
  "dist/core/charts/navigate.d.ts",
  "dist/core/charts/scale.d.ts",
  "dist/core/charts/svg.d.ts",
  "dist/core/charts/theme.d.ts",
  "dist/core/charts/types.d.ts",
  "dist/elements/avatar.d.ts",
  "dist/elements/avatar.mjs",
  "dist/elements/css/avatar.css",
  "dist/elements/css/avatar.d.ts",
  "dist/elements/css/avatar.js",
  "dist/elements/css/rating.css",
  "dist/elements/css/rating.d.ts",
  "dist/elements/css/rating.js",
  "dist/elements/css/bar-chart.css",
  "dist/elements/css/bar-chart.d.ts",
  "dist/elements/css/bar-chart.js",
  "dist/elements/css/line-chart.css",
  "dist/elements/css/line-chart.d.ts",
  "dist/elements/css/line-chart.js",
  "dist/elements/css/pie-chart.css",
  "dist/elements/css/pie-chart.d.ts",
  "dist/elements/css/pie-chart.js",
  "dist/elements/css/sparkline.css",
  "dist/elements/css/sparkline.d.ts",
  "dist/elements/css/sparkline.js",
  "dist/elements/css/gauge.css",
  "dist/elements/css/gauge.d.ts",
  "dist/elements/css/gauge.js",
  "dist/elements/css/scatter-chart.css",
  "dist/elements/css/scatter-chart.d.ts",
  "dist/elements/css/scatter-chart.js",
  "dist/elements/css/radar-chart.css",
  "dist/elements/css/radar-chart.d.ts",
  "dist/elements/css/radar-chart.js",
  "dist/elements/css/meter.css",
  "dist/elements/css/meter.d.ts",
  "dist/elements/css/meter.js",
  "dist/elements/css/timeline.css",
  "dist/elements/css/timeline.d.ts",
  "dist/elements/css/timeline.js",
  "dist/elements/css/expansion-panel.css",
  "dist/elements/css/expansion-panel.d.ts",
  "dist/elements/css/expansion-panel.js",
  "dist/elements/css/stepper.css",
  "dist/elements/css/stepper.d.ts",
  "dist/elements/css/stepper.js",
  "dist/elements/expansion-panel.d.ts",
  "dist/elements/expansion-panel.mjs",
  "dist/elements/index.d.ts",
  "dist/elements/index.mjs",
  "dist/elements/preupgrade.css",
  "dist/elements/rating.d.ts",
  "dist/elements/rating.mjs",
  "dist/elements/bar-chart.d.ts",
  "dist/elements/bar-chart.mjs",
  "dist/elements/line-chart.d.ts",
  "dist/elements/line-chart.mjs",
  "dist/elements/pie-chart.d.ts",
  "dist/elements/pie-chart.mjs",
  "dist/elements/sparkline.d.ts",
  "dist/elements/sparkline.mjs",
  "dist/elements/gauge.d.ts",
  "dist/elements/gauge.mjs",
  "dist/elements/scatter-chart.d.ts",
  "dist/elements/scatter-chart.mjs",
  "dist/elements/radar-chart.d.ts",
  "dist/elements/radar-chart.mjs",
  "dist/elements/meter.d.ts",
  "dist/elements/meter.mjs",
  "dist/elements/timeline.d.ts",
  "dist/elements/timeline.mjs",
  "dist/elements/stepper.d.ts",
  "dist/elements/stepper.mjs",
  "dist/index.d.ts",
  "dist/index.mjs",
  "dist/react/index.d.ts",
  "dist/react/index.mjs",
  "dist/solid/index.d.ts",
  "dist/solid/index.mjs",
  "dist/styles.css",
  "dist/svelte/Accordion.svelte",
  "dist/svelte/Accordion.svelte.d.ts",
  "dist/svelte/Avatar.svelte",
  "dist/svelte/Avatar.svelte.d.ts",
  "dist/svelte/ExpansionPanel.svelte",
  "dist/svelte/ExpansionPanel.svelte.d.ts",
  "dist/svelte/Step.svelte",
  "dist/svelte/Step.svelte.d.ts",
  "dist/svelte/Stepper.svelte",
  "dist/svelte/Stepper.svelte.d.ts",
  "dist/svelte/avatar-runtime.mjs",
  "dist/svelte/Rating.svelte",
  "dist/svelte/Rating.svelte.d.ts",
  "dist/svelte/rating-runtime.mjs",
  "dist/svelte/index.d.ts",
  "dist/svelte/index.js",
  "dist/svelte/runtime.mjs",
  "dist/vue/index.d.ts",
  "dist/vue/index.mjs",
  "package.json",
  "src/styles/components/_avatar.scss",
  "src/styles/components/_rating.scss",
  "src/styles/components/_bar-chart.scss",
  "src/styles/components/_line-chart.scss",
  "src/styles/components/_pie-chart.scss",
  "src/styles/components/_sparkline.scss",
  "src/styles/components/_gauge.scss",
  "src/styles/components/_scatter-chart.scss",
  "src/styles/components/_radar-chart.scss",
  "src/styles/components/_meter.scss",
  "src/styles/components/_timeline.scss",
  "src/styles/components/_colorpicker.scss",
  "src/styles/components/_expansion-panel.scss",
  "src/styles/components/_form.scss",
  "src/styles/components/_stepper.scss",
  "src/styles/core/_layout.scss",
  "src/styles/core/_charts.scss",
  "src/styles/elements/_avatar.scss",
  "src/styles/elements/_bar-chart.scss",
  "src/styles/elements/_preupgrade.scss",
  "src/styles/elements/_rating.scss",
  "src/styles/elements/_line-chart.scss",
  "src/styles/elements/_pie-chart.scss",
  "src/styles/elements/_sparkline.scss",
  "src/styles/elements/_gauge.scss",
  "src/styles/elements/_scatter-chart.scss",
  "src/styles/elements/_radar-chart.scss",
  "src/styles/elements/_meter.scss",
  "src/styles/elements/_timeline.scss",
  "src/styles/elements/_expansion-panel.scss",
  "src/styles/elements/_stepper.scss",
  "src/styles/index.scss",
];

const SHIPPED_FIELDS = [
  "name",
  "version",
  "type",
  "exports",
  "main",
  "module",
  "types",
  "files",
  "peerDependencies",
  "peerDependenciesMeta",
  "sideEffects",
  "repository",
  "bugs",
  "homepage",
  "license",
  "keywords",
  "description",
  "author",
];

const run = (command, args, cwd) => {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, `${command} ${args.join(" ")}\n${result.error ?? ""}\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
};

const wildcardValues = (entry, conditions) => {
  const target = typeof conditions === "string" ? conditions : conditions.import;
  const parts = target?.slice(2).split("*");
  assert.equal(parts?.length, 2, `Expected a wildcard runtime target for ${entry}`);
  const [prefix, suffix] = parts;
  // Match runtime files so declaration-only components do not become imports.
  const values = EXPECTED_PATHS
    .filter(path => path.startsWith(prefix) && path.endsWith(suffix))
    .map(path => path.slice(prefix.length, path.length - suffix.length))
    .filter(Boolean);
  assert.ok(values.length, `No packed runtime targets match ${entry}`);
  return values;
};

// Exercise the release tarball consumers receive, outside the source checkout.
const root = process.cwd();
const source = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const fixture = mkdtempSync(join(tmpdir(), "material-addons-package-"));
try {
  const packed = releasePack({ root, destination: fixture, log: false });
  assert.deepEqual([...packed.files].sort(), [...EXPECTED_PATHS].sort());

  const modules = join(fixture, "node_modules");
  const addon = join(modules, "material-addons");
  mkdirSync(addon, { recursive: true });
  run("tar", ["-xzf", packed.tarball, "--strip-components=1", "-C", addon], root);
  // The default tree entry must not pull vlist: the virtual entry is the
  // only tree module that may, and it keeps vlist external.
  {
    const read = (path) => readFileSync(join(addon, path), "utf8");
    assert(!read("dist/components/tree/index.mjs").includes("vlist"), "the default tree entry bundles vlist");
    assert(read("dist/components/tree/virtual.mjs").includes("vlist"), "the virtual tree entry lost its vlist import");
  }
  symlinkSync(resolve(root, "node_modules/material"), join(modules, "material"), "junction");
  // The package's one runtime dependency installs with it; the fixture links
  // the copy the checkout tested against
  symlinkSync(resolve(root, "node_modules/vlist"), join(modules, "vlist"), "junction");
  const pkg = JSON.parse(readFileSync(join(addon, "package.json"), "utf8"));
  assert.equal(Object.hasOwn(pkg, "scripts"), false);
  assert.equal(Object.hasOwn(pkg, "devDependencies"), false);
  for (const field of SHIPPED_FIELDS) {
    assert.deepEqual(pkg[field], source[field], field);
  }
  // The published peer tracks the tested release with a caret, as the release
  // brief requires: the development dependency may pin, the peer may not.
  assert.equal(pkg.peerDependencies.material, `^${source.devDependencies.material}`);
  // The Svelte entry is a bundler condition first and an import second, as
  // Material's own entry is: a plain import (md3.io's) must resolve it too.
  assert.equal(pkg.exports["./svelte"].svelte, "./dist/svelte/index.js");
  assert.equal(pkg.exports["./svelte"].import, "./dist/svelte/index.js");
  // An open major range would claim a Solid 2 that this package was never
  // tested against; the peer is the tested 1.x.
  assert.equal(pkg.peerDependencies["solid-js"], ">=1.8 <2");

  const specifiers = new Set();
  const adapters = new Map([["./react", "react"], ["./vue", "vue"], ["./solid", "solid-js"]]);
  for (const [entry, conditions] of Object.entries(pkg.exports)) {
    const values = entry.includes("*") ? wildcardValues(entry, conditions) : [""];
    for (const value of values) {
      const paths = typeof conditions === "string" ? [conditions] : Object.values(conditions);
      for (const path of paths) {
        const resolvedPath = path.replace("*", value);
        assert.ok(existsSync(join(addon, resolvedPath)), `Missing export: ${resolvedPath}`);
      }
      if (typeof conditions !== "string" && !adapters.has(entry) && entry !== "./svelte") {
        specifiers.add(entry === "." ? pkg.name : pkg.name + entry.slice(1).replace("*", value));
      }
    }
  }
  run(process.execPath, ["--input-type=module", "-e", `
    import assert from 'node:assert/strict';
    import { createRequire } from 'node:module';
    assert.equal(process.versions.bun, undefined);
    for (const name of ['window', 'document', 'HTMLElement', 'customElements']) {
      assert.equal(typeof globalThis[name], 'undefined', name);
    }
    const { FIRST_FIT, SURFACE_EVENTS, surfaceKit } = await import('material-addons/playground');
    assert.match(FIRST_FIT, /window\.playgroundFirstFit/);
    assert.deepEqual(SURFACE_EVENTS, { OPEN: 'playground:open', STATE: 'playground:state', EDIT: 'playground:edit' });
    assert.equal(typeof surfaceKit, 'function');
    const require = createRequire(import.meta.url);
    for (const specifier of ${JSON.stringify([...specifiers])}) {
      const esm = await import(specifier);
      if (!specifier.includes('/elements/css/')) assert.ok(Object.keys(esm).length, specifier + ' has no exports');
      // ESM only, as material 3: no require condition, so require does not resolve
      assert.throws(() => require(specifier), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' }, specifier);
    }
  `], fixture);
  for (const [entry, peer] of adapters) {
    symlinkSync(resolve(root, "node_modules", peer), join(modules, peer), "junction");
    const name = entry === "./vue" ? "MStepper" : "Stepper";
    const child = entry === "./vue" ? "MStep" : "Step";
    const prefix = entry === "./vue" ? "M" : "";
    run(process.execPath, ["--input-type=module", "-e", `
      import assert from 'node:assert/strict';
      const adapter = await import(${JSON.stringify(pkg.name + entry.slice(1))});
      assert.ok(adapter.${name} && adapter.${child});
      assert.ok(adapter.${prefix}Avatar);
      assert.ok(adapter.${prefix}Alert);
      assert.ok(adapter.${prefix}Rating);
      assert.ok(adapter.${prefix}NavigationTabs);
    `], fixture);
  }
  assert.match(readFileSync(join(addon, "dist/react/index.mjs"), "utf8"), /^"use client";/);
  run(process.execPath, ["--conditions=svelte", "--input-type=module", "-e", `
    import assert from 'node:assert/strict';
    assert.match(import.meta.resolve("material-addons/svelte"), new RegExp("dist/svelte/index[.]js$"));
  `], fixture);
  for (const peer of ["react", "vue", "solid-js", "svelte"]) {
    assert.equal(pkg.peerDependenciesMeta[peer]?.optional, true, peer);
  }
  console.log(`Packed ${pkg.name}@${pkg.version}: manifest has no scripts or devDependencies; ${packed.files.length} paths; ${specifiers.size} entry points import as ESM and refuse require.`);
  for (const path of [
    "dist/elements/preupgrade.css",
    "dist/components/avatar/index.mjs",
    "dist/elements/avatar.mjs", "dist/elements/css/avatar.css",
    "dist/components/alert/index.mjs",
    "dist/elements/alert.mjs", "dist/elements/css/alert.css",
    "dist/components/rating/index.mjs",
    "dist/elements/rating.mjs", "dist/elements/css/rating.css",
  ]) {
    const bytes = readFileSync(join(addon, path));
    console.log(`${path}: ${bytes.length} B raw, ${gzipSync(bytes, { level: 9 }).length} B gzip`);
  }
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
