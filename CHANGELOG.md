# Changelog

Published as `mtrl-addons` up to 0.9.x. This file has written notes from 0.8.0, and the commit history below for everything earlier.

## [3.4.0] - 2026-12-22

### Breaking changes

- `createPaginator` / `<m-paginator>`: the `numbered`, `siblingCount`,
  `boundaryCount`, `ends`, `firstLabel` and `lastLabel` options, the
  `setNumbered` method and the `numbered`, `sibling-count`, `boundary-count`,
  `first-label`, `last-label` and `no-ends` element attributes are removed. Use
  `look` (`"range"` or `"dots"`) and `maxDots` instead.
- The default paginator no longer draws first and last buttons; the old
  default `ends: true` is gone — add your own first/last buttons if you want
  them.
- The default `pageSizeLabel` is now `Items per page` (was `Rows per page`); set
  `pageSizeLabel: "Rows per page"` to keep the old text.
- `paginator.select` was an `HTMLSelectElement` (`select.value`,
  `select.options`, `dispatchEvent`) and is now the library's select component
  in the `range` look — use `getValue()` / `getOptions()` — and is `undefined`
  in the `dots` look; `paginator.range` is likewise `undefined` in the `dots`
  look.

### Added

- The paginator gets two looks. `look="range"` shows an items-per-page select,
  the live `1–10 of 100` range and previous/next icon buttons. `look="dots"`
  shows previous, one dot per page capped by `maxDots` (default 7, with a sliding
  window and smaller edge dots when more pages lie beyond them) and next; each
  dot keeps a 48x48 target, the current page carries `aria-current="page"`, and
  the dots are one roving tab stop with arrow, Home and End movement.

### Fixed

- **Accordion**: in table layout, non-end-aligned label columns keep a 160 px
  minimum, cell overflow is contained, and the table scrolls inline
  (`overflow-x: auto`) in narrow containers, so column labels never collapse
  or overlap adjacent cells.
- **Virtual list**: striped rows shade odd rows with the
  `surface-container-low` Material token when only `material/styles/list` and
  the add-on stylesheet are loaded.
- **Accordion and virtual list**: a custom `config.prefix` now applies to the
  components' classes and custom properties, so both can be themed under
  another prefix. (The snapshot storage key is unchanged.)

## [3.3.0] - 2026-12-20

### Added

- The virtual list: `createVirtualList` adapts `vlist` with Material list
  anatomy, keyed selection and focus across recycling, and Selection, A11y,
  Groups and Scrollbar recipes. `material-addons/virtual-list/recipes` adds
  Search, Sortable, Transition and Carousel recipes with their own
  `recipes.css` stylesheet. `vlist` `^3.12.0` is a runtime dependency.
- The accordion: `createAccordion` and `<m-accordion-list>` provide a
  table-shaped disclosure list with Drawer reveal motion and rich panel rows,
  plus the table layout, sorting, indented sub-rows and rich panels.
- The chart core behind `material-addons/charts`: stable theme-derived series
  slots with dash, marker and hatch fallbacks, band, linear, time and radial
  scales, an inline SVG plot, a native data table, a polite live status line
  and point navigation on a single tab stop. `createBarChart`,
  `createLineChart`, `createPieChart`, `createSparkline`, `createGauge`,
  `createScatterChart` and `createRadarChart` and their elements build on it.
- `createEventCalendar` and `<m-event-calendar>` show a read-only month grid
  and chronological agenda over keyed events, with controlled navigation,
  display time zones and a keyboard date grid.
- `createNavigationTabs` and `<m-navigation-tabs>` add page links with a
  current-page indicator, server rendering and React, Vue, Solid and Svelte
  adapters.
- `createTimeline` and `<m-timeline>` show a read-only chronological list
  with stable event ids and native list and time semantics.
- `createPaginator` and `<m-paginator>` provide page navigation, a live
  item range, a rows-per-page selector and optional numbered buttons.
  Page changes are cancellable.
- `createBreadcrumb`, `<m-breadcrumb>` and `<m-breadcrumb-item>` show
  the ancestor trail and identify the current page. Long trails can
  collapse their middle items into a menu while keeping the first and
  current items visible.
- `createAlert` and `<m-alert>` provide inline severity notices in tonal,
  outlined and filled variants, with an optional action and cancellable
  dismissal. Dismissing a focused alert moves focus to the next eligible
  control, or to the previous one if needed.
- `createRating` and `<m-rating>` support whole and half stars, keyboard
  input, a read-only score and form submission with required validation.
- `createOtpField`, `createNumberField`, `createFieldset`,
  `createCheckboxGroup`, `createDateTimePicker`, `createDurationPicker`,
  `createAvatarGroup`, `createPopover` and `createPreviewCard` add new form,
  grouping, overlay and preview controls.
- The paginator, breadcrumb, alert, rating, navigation tabs, charts and
  other new components ship with shadow styles and framework adapters.

### Changed

- The package requires `material` `^3.20.1` as its Material peer dependency.
- The virtual list recipes ship in the optional
  `material-addons/virtual-list/recipes` entry and `recipes.css` stylesheet,
  keeping the shared virtual list stylesheet within its size budget.

### Fixed

- The color picker positions its saturation and brightness area handle by
  percentage like the hue and opacity handles, so its coordinates hold after
  a plain append, when a hidden dialog or popover is shown and across resizes.
- Horizontal stepper headers give each label its natural width and let the
  connectors take the remaining space. Labels keep words intact, and the
  stepper switches to compact mode when the full row cannot fit.

### Removed

- The autocomplete component, published in 3.2.0, is removed; nothing replaces
  it. Filtering belongs to the select, in a later material release.
- The expansion panel, published in 3.2.0, is removed; use the accordion
  instead.
- The 18 components built after 3.2.0 and dropped before release are table,
  data-grid, sort-header, tree, long-list, image-list, page-indicator,
  context-menu, playground, surface, scroll-area, link, field-wrapper,
  time-text, meter, navigation-menu, menubar and transfer-list.

## [3.2.0] - 2026-11-20

### Added

- The expansion panel and the accordion: `createExpansionPanel` and
  `createAccordion`, exported from the package root and from
  `material-addons/components/expansion-panel`, with the outlined, elevated
  and filled variants, density and logical placement, a `value` model, the
  cancellable before-events, lazy content and footer actions, and a group
  that keeps one panel open unless `multiSelect` is set, with arrow, Home
  and End navigation.
- `<m-expansion-panel>` and `<m-accordion>`, client custom elements whose
  authored value is applied once their children are claimed, with
  cancelable `beforeopen` and `beforeclose` events on the host and the
  `open` attribute following the committed state, silent updates included.
  Their shadow stylesheet is
  `material-addons/elements/css/expansion-panel`.
- The avatar: `createAvatar`, with an image, initials or an icon glyph,
  the sizes and shapes, the badge and click behaviour, and `<m-avatar>` with
  its shadow stylesheet.
- The skeleton: `createSkeleton` and its creator map, with text, circle and
  rectangle placeholders that fill a layout's real hosts and are replaced in
  place by `reveal()`, the layout and form integration, and `<m-skeleton>`
  with its shadow stylesheet.
- Generated React, Vue, Svelte and Solid wrappers for the autocomplete and
  its option, beside the stepper's; the expansion panel, the accordion, the
  avatar and the skeleton use the same generator, with typed event maps
  derived from the element contracts.

### Changed

- The `./svelte` export condition names the built entry at
  `dist/svelte/index.js`, so a Svelte-aware bundler resolves the module the
  package documents.
- The solid-js peer is `>=1.8 <2`, the tested range, rather than an open
  range that would claim a Solid 2 the package was not tested against.

## [3.1.0] - 2026-11-19

### Added

- The stepper: `createStepper`, exported from the package root and from
  `material-addons/components/stepper`, with steps, linear or free
  progression, a three-stage validation pipeline, a cancellable
  `beforechange`, declarative `data-stepper-*` actions, an auto orientation
  that follows the container width, `focusOnAction` for where focus goes
  after a panel action, and the compact displays `count`, `dots` and
  `progress` beside the default `labels`.
- `<m-stepper>` and `<m-step>`, client custom elements built on
  `material/elements`, exported from `material-addons/elements` and
  `material-addons/elements/stepper`. Their shadow stylesheet is
  `material-addons/elements/css/stepper`. Server rendering is deferred.
- The `_stepper.scss` stylesheet and its pre-upgrade rules, built from the
  `--mtrl-sys-*` tokens, forwarding through `material-addons/styles`.
- Add an autocomplete factory and client custom elements with keyboard
  selection, free-form or strict values, and optional async suggestions.
- Generated React, Vue, Svelte and Solid wrappers for the stepper and step
  elements, with typed event maps derived from the element contract; the
  framework peers are optional.

### Changed

- Require the tested Material 3.15.1 peer for the stepper and autocomplete element contracts.

## [3.0.0] - 2026-10-04

The first stable release for material 3, and everything since 0.9.0. There
is no 1.0.0: this is the release 0.9.0 calls mtrl-addons 1.0. The
3.0.0-next.0 entry below shipped while material 3 was a pre-release itself.

### Renamed

- The package is material-addons; it was published as mtrl-addons up to
  0.9.x, for mtrl 0.10.x. Switch the dependency — remove mtrl-addons,
  install material-addons with material beside it. Switch the import —
  every mtrl-addons specifier becomes material-addons: the root, and the
  styles, layout, gestures and components subpaths alike.

### Breaking changes

- The peer range is material ^3.0.0 (0.9.0 required mtrl ^0.10.5).
- ESM only. The CommonJS builds (dist/**/*.cjs) and every require
  condition are removed; main is dist/index.mjs. require('material-addons')
  no longer resolves: use import, or await import('material-addons') from
  CommonJS. material 3 made the same change.
- material 3 removed pipe, createBase, withElement, withEvents,
  withLifecycle, withDisabled, hasEmit, hasLifecycle and their types
  from its root. material-addons imports them from material/core/compose,
  and EventCallback from material/core/state.
- The text field's classes are mtrl-text-field… and the tag is
  <m-text-field>. The colour picker's styles select those classes.
- A layout applies its items' class and className as written: the
  automatic mtrl- prefix is gone, and the prefix option (layout-wide or
  per item) is deprecated and no longer has an effect.

### Migration

- Import material-addons with import, not require.
- Upgrade material to 3 alongside it. Code of your own that imported the
  composition core from 'material' moves it to 'material/core/compose'
  (material's migration table lists every name).
- Rename the dependency and every specifier (see Renamed).
- A layout item's class is the class it is given. Before,
  ['div', { class: 'card' }] rendered class="mtrl-card"; now it renders
  class="card". Write 'mtrl-card' yourself where a stylesheet wants it.
- rawClass keeps working and is deprecated until 4.0.0: appended after
  class, as written, on every schema shape — an object schema's rawClass
  under prefix: false was previously not merged. Use class alone.

### Changed

- null, undefined and "" are equal when the form decides it is modified,
  including the fields getModifiedData returns.
- The README's examples are checked in Chromium against the packed package
  and the installed material, in CI and before a release (bun run
  readme:check).

### Fixed

- `setData(data, true)` loads a record: new baseline, not modified, Save stays disabled. `setData(data)` and `setFieldValue(name, value)` keep that baseline, recompute the modified state, and emit `state:change` when it changes. `isModified()` only reads.
- `setData(data, true)` on a form the user has edited disables Save and Cancel.
- A caller that relied on a non-silent `setData` leaving Save disabled now sees Save enable when the new values differ from the baseline: pass `true` to load a record. A non-silent `setData` whose values differ from the baseline also arms the unsaved-changes protection (the `beforeunload` warning, and `data:conflict` on the next non-silent `setData`). `setFieldValue(name, value, true)` emits `state:change` when the modified state flips.
- A select in a form takes a silently set value (`setData(data, true)`, `setFieldValue(name, value, true)`) on material 3: it is recognised by `getOptions` and updated through `setValue`, so the selected option follows the value.

## [3.0.0-next.0] - 2026-10-02

There is no 1.0.0. material-addons 3.0.0 is this package's continuation
for material 3. It was published as mtrl-addons up to 0.9.x, for mtrl 0.10.x.

### Breaking changes

- The package name is material-addons. The version is 3.0.0-next.0.
- The peer range is material ^3.0.0-next.0 while 3.0.0-next.0 is the
  only release. The 3.0.0 release moves the peer to ^3.0.0.
- The text field's classes are mtrl-text-field… and the tag is
  <m-text-field>. The colour picker's styles select those classes.

For material 3. material-addons is ESM-only, and takes material's
composition core from its subpaths, as material 3 removes it from the
package root.

- ESM only. The CommonJS builds (dist/**/*.cjs) and every require
  condition are removed; main is dist/index.mjs. require('material-addons')
  no longer resolves: use import, or await import('material-addons') from
  CommonJS. material 3 made the same change.
- material 3 removed pipe, createBase, withElement, withEvents,
  withLifecycle, withDisabled, hasEmit, hasLifecycle and their types
  from its root. material-addons imports them from material/core/compose,
  and EventCallback from material/core/state.

### Migration

- Import material-addons with import, not require.
- Upgrade material to 3 alongside it. Code of your own that imported the
  composition core from 'material' moves it to 'material/core/compose'
  (material's migration table lists every name).

### Changed

- null, undefined and "" are equal when the form decides it is modified,
  including the fields getModifiedData returns.

## [0.9.0] - 2026-10-02

For mtrl 0.10.5, which writes "text field" as two words.

Note, 2026-10-02: the release this entry calls mtrl 1.0 was published as
material 3.0.0, and the mtrl-addons 1.0 it names as material-addons 3.0.0.
The entry is kept as it was published.

### Breaking changes

- The peer range is mtrl ^0.10.5 (it was ^0.10.0-next.0). mtrl-addons
  now imports createTextField, which mtrl exports from 0.10.5; an
  older mtrl no longer satisfies the range. Upgrade mtrl to 0.10.5.
  mtrl-addons 0.9.x is for mtrl 0.10.x only: the range excludes mtrl
  1.0, which is ESM-only. mtrl 1.0 needs mtrl-addons 1.0.

### Changed

- The colour picker's hex field is made with createTextField, and
  the README's and the form's examples use it. mtrl 0.10.5 deprecates
  createTextfield, and mtrl 1.0 removes it.
- The form's doc example gives its chips a label, not a text: mtrl
  1.0 removes a chip's text.

## [0.8.0] - 2026-09-16

vlist and the viewport leave the package. mtrl-addons is the layout
schema, the gesture system, the compose utilities, the form builder and
the colour picker.

### Breaking changes

- createVList, VListConfig, VListComponent and the
  mtrl-addons/components/vlist/constants entry are removed, with the
  vlist styles. For virtual lists, use the standalone vlist package.
- createViewport, the viewport feature enhancers (withBase, withVirtual,
  withScrolling, withScrollbar, withRendering, withCollection,
  withPlaceholders, withEvents), the viewport types and constants, and
  the mtrl-addons/viewport entry point are removed. Nothing in the
  package used them once vlist was gone, and no test covered them.
- The list manager, removed earlier, leaves no references behind; the
  orphaned-function script that analysed it is gone.

### Changed

- The form's event handlers and the controller's data state declare
  their real types, so a composed form type-checks against mtrl 0.8,
  whose pipe is typed. The peer range accepts mtrl 0.7 and 0.8.
- README, CLAUDE.md and AI.md describe what the package still contains;
  their examples use the layout system.

## Commit history

Every commit from the first to 0.9.0, newest first, with the tags marked where they were made.

**→ v0.8.0**

### 2026-09-16

- chore(build): drop the viewport build entry and the last list-manager mentions
- feat(viewport)!: remove the viewport and the last list-manager references
- feat(vlist)!: remove the virtual list component

### 2026-09-07

- test: benchmarks stop failing the suite when the machine is busy
- chore(ci): pin the runners to bun 1.4, the version we develop on
- fix(build): the stylesheets resolve mtrl as a package, not as a sibling folder
- ci: run the tests and the build on every push and pull request
- ci: publish from a version tag, as mtrl does
- fix(package): drop the development condition from every export

**→ v0.7.2**

### 2026-06-16

- feat(form): add blocking-overlay disable that can't re-enable Apply

### 2026-03-30

- fix(stats): use first visible item position (start+1) instead of last (end+1)
- fix(test): remove orphaned collection and selection test files
- fix(test): add 30s timeout to memory pressure stress benchmark

**→ v0.7.0**

### 2026-03-23

- fix(form): sync field value tracker on reset and clear
- fix(form): use per-instance field value tracker instead of shared singleton

### 2026-02-07

- feat(vlist): add markPendingRemoval method for early pending marking

### 2026-02-03

**→ v0.6.0**

- docs: add tree-shaking documentation and comprehensive README
- feat(components): improve tree-shaking with constants subpath exports

### 2026-01-29

**→ v0.5.6**

- fix(vlist): reset viewport state and prevent scrolling on clear()
- fix(viewport): reset scrolled state on clear and reload
- fix(viewport): force visible range recalculation after data loads

**→ v0.5.5**

- perf(viewport): add RAF-based render throttling for scroll events
- chore(viewport): remove performance debug logging
- perf(vlist): fix scroll blocking caused by duplicate event listeners
- perf(viewport): add performance logging that mysteriously fixes scroll blocking
- perf(viewport): fix scroll blocking by not awaiting loadMissingRanges
- fix(viewport): correct position display at bottom of large compressed lists
- feat(viewport): add ResizeObserver to handle container resize
- fix(vlist): show last visible item position in stats footer

### 2026-01-28

**→ v0.5.4**

- fix(viewport): only fetch missing data when visible range has gaps
- fix(vlist): scrolled shadow
- feat(core): emove debug logs
- fix(vlist): fix scroll restore extra page 1 request
- feat(vlist): add withStats, withVelocity, withScrollRestore features
- feat(vlist): auto-inject search/filters to collection adapter

### 2026-01-27

- fix(vlist): prevent scroll reset when using scrollbar
- fix(vlist): fix reloadAt selection not applying --selected class
- perf(viewport): optimize sparse array operations for large lists
- feat(vlist): add withSearch, withFilter, withLayout features

### 2026-01-25

**→ v0.5.3**

- chore(deps): update mtrl peer dependency to ^0.6.2
- chore(deps): update mtrl peer dependency to ^0.6.0

**→ v0.5.2**

- fix(types): resolve all TypeScript declaration errors
- fix(colorpicker): resolve TypeScript declaration errors
- fix(colorpicker): prevent unintended closing of dropdown/dialog picker

**→ v0.5.0**

- feat(colorpicker): add compact density, opacity bar, and improved hue bar
- feat(colorpicker): add pipette feature for pixel color sampling

**→ v0.4.4**

- refactor(colorpicker): use mtrl core composition pattern and improve UX
- feat(colorpicker): add colorpicker component with area, hue slider, swatches, and dropdown variants

### 2026-01-24

**→ v0.4.3**

- fix(form): don't auto-disable controls after custom onSubmit handler

**→ v0.4.2**

- feat(form): expose snapshot() method in public API
- fix(form): disable buttons during submit and fix protection overlay removal

### 2026-01-23

**→ v0.4.0**

- feat(vlist): add reload() and clear() methods for efficient list refresh

### 2026-01-18

**→ v0.3.9**

- fix(form): improve protection overlay behavior
- feat(form): add change protection with blocking overlay

### 2026-01-17

- feat(vlist): add reload() method for efficient search updates

**→ v0.3.8**

- feat(vlist): add MD3-compliant keyboard navigation and accessibility

### 2026-01-16

- fix(types): resolve TypeScript declaration errors

### 2026-01-12

- fix(form): show server error message instead of HTTP status
- feat(form): add automatic field validation with error display

**→ v0.3.5**

- feat(form): add scroll indicator when body is scrolled

**→ v0.3.4**

- feat(vlist): add subtle scroll indicator when list is not at top

**→ v0.3.3**

- fix(viewport): priority request handling for slow networks

### 2026-01-11

**→ v0.3.2**

- feat(viewport): improve momentum scrolling and make it configurable

**→ v0.3.1**

- feat(viewport): add configurable cache settings and fix eviction bug
- fix(form): trigger dirty state on file input changes
- fix(viewport): add touch scrolling support and fix momentum direction

### 2026-01-09

- feat(viewport): add maintainDomOrder option for correct CSS selector support
- feat(vlist): add addItem and addItems API methods

### 2026-01-08

- fix(form): properly handle select components in setFieldValue

### 2026-01-06

**→ v0.2.6**

- feat(viewport): add stopOnClick option to scrolling config

### 2026-01-05

**→ v0.2.5**

### 2026-01-03

- fix(form): support silent setValue for components without input element
- fix(form): event deduplication, silent setData sync, and textfield --empty class
- refactor(form): simplify with DATA_STATE and auto-wire controls
- feat(form): add functional form component with mtrl composition
- fix: correct package exports to point to dist files
- chore: include src/styles in npm package for SCSS imports

### 2026-01-01

- feat(vlist): add autoSelectFirst option and data-id attribute support

### 2025-12-31

- 0.2.2
- feat(vlist): add pending removals tracking to prevent race conditions
- feat(vlist): add silent parameter to selectById to prevent triggering selection events

### 2025-12-29

- fix(viewport): fix memory leak and optimize HTML template rendering
- perf(rendering): optimize string template parsing
- feat(viewport): add cache eviction and memory diagnostics
- fix(viewport): fix memory leaks in collection and rendering features
- fix(vlist): fix multi-item removal causing double decrement and stale data
- feat(vlist): add selectAtIndex, selectNext, selectPrevious methods
- fix(viewport): fix item removal and empty list handling

### 2025-12-28

- fix(viewport): update items container height on virtual size change
- feat(vlist): add removeItem and removeItemById methods

### 2025-12-09

- fix(vlist): only merge defined values in updateItemById
- feat(vlist): add updateItemById for in-place item updates

### 2025-12-08

- fix(collection): emit selectId event when initialScrollIndex is 0
- fix(viewport): correct initialScrollIndex for compressed virtual space
- chore(vlist): remove debug logs
- feat(vlist): add selectId config for auto-selection after initial load

### 2025-11-28

- wip(vlist): simplify selection feature - apply on render events
- wip(viewport): sync scroll position between virtual and scrolling features

### 2025-11-27

- feat(viewport): add AbortController support to collection feature

### 2025-11-17

- fix(docs): update CLAUDE.md to reflect actual package structure
- docs: consolidate AI assistant documentation into CLAUDE.md

### 2025-08-29

**→ v0.2.1**

- chore: fix type declarations and exports/imports
- chore: enhance build script

### 2025-08-07

**→ v0.2.0**

**→ v0.2.0**

- feat(core): add gestures

**→ v0.1.3**

- feat(styles): enhance styles
- feat(core): implement rawClass option
- feat(core): enhance viewport scroll sensitivity

### 2025-07-29

- feat(components): remove vlist selection feature debug logs
- feat(core): comment viewport debug logs
- feat(core): enhance view port items position at the end of the list using proper padding based on styles
- fix(core): viewport last range items position
- feat(core): implement viewport cursor pagination strategy

### 2025-07-27

- feat(core): remove collection merging requests for now

### 2025-07-26

- feat(core): enhance viewport classes
- feat(core): simplify auto detect item size
- feat(core): enhance auto detect item size calculation
- feat(core): normalize item size variable name
- feat(core): remove config backward compatibility
- feat(core): enhance viewport and vlist config structure
- feat(core): use BEM class system and generic names for the viewport items

### 2025-07-25

- fix: view port items rendering on slow network
- feat(styles): remove unused list styles
- feat(core): remove debug consoles
- fix(core): prevent too much request when using the scrollbar indicator
- feat(core): prevent extra request when we start scrolling using the mouse wheel
- feat(core): enhance scrollbar scrolling using velocity to prevent massive number of requests
- fix(core): scroll to page not showing the placeholder

### 2025-07-24

- feat(core): optimize view port
- feat(core): viewpport optimization
- feat(core): remove unused collection module

### 2025-07-23

- feat(core). temporary collection bridge
- test(core): remove unused tests
- feat(chore): enhance package.json, build and add bun.lock in .gitignore
- fix(core): viewport collection feature
- feat(core): add adapter collection feature
- feat(core): add momentum view port feature
- feat(core): clean up view port and collection refactoring
- feat(core): refactor the collection module to use a usual composable pattern

### 2025-07-22

- feat(core): clean up view port debug logs
- feat(core): uncoupled viewport scrollbar
- feat(core): optimize view port scrollbar smoothness
- fix(core): viewport scrollbar
- fix(core): placeholders not replaced
- feat(core): new api function scrollToPage
- feat(core): optimize viewport placeholders rendering
- feat(core): implement the view port placeholders
- feat(core): optimize viewport loading

### 2025-07-21

- feat(core): remove viewport deferred cleanup
- fix(core): items position after a fast mouse wheel scrolling session
- feat(core): reactor view port phase 3

### 2025-07-20

- feat(core): refactor viewport phase 2
- feat(core): refactor viewport
- feat(core): viewport is working with placeholders
- feat(core): view port first working iteration
- feat(core): prepare core viewport and vlist

### 2025-07-19

**→ v0.1.1**

### 2025-07-18

- feat(core): enhance default list manager constants
- fix(core): list manager viewport rendering constants
- feat(chore): add AI.md
- feat(scripts): add analyze orphaned functions
- feat(core): clean list manager viewport constants
- feat(core): list manager update default constants
- feat(core): clean list manager constants and console logs
- feat(core): remove unused constants from list manager
- feat(styles): enhance list item placeholder
- feat(core): enhance viewport placeholders

### 2025-07-17

- feat(core): implement list manager viewport item placeholders
- feat(core): optimize and clean list manager modules
- feat(core): prevent massive number of requests during scrolling by using queue
- fix(core): remove transition on scrollbar indicator
- fix(core): list manager viewport scrollbar delay
- feat(core): update totalItems for static list
- feat(core): remove debug console
- feat(core): remove debug logs
- feat(core): remove all reference to standard scrolling
- feat(core): list manager viewport to use unified scrolling method
- fix(core): list-manager not showing the last item of the list
- fix(core): fix list not seeing the last items properly
- feat(core): enhance list manager when scrolling to the very bottom using the scrollbar indicator
- feat(core): enhance scrolling position after using scrollbar indicator

### 2025-07-16

- feat(core): handle list-manager scrollbar
- fix(core): fix list manager scrolling mechanism
- test(core): add collection and list manager specific tests
- feat(core): refactor list manager viewport
- feat(core): remove deferred collection mechanism
- feat(core): enhance list manager manual scrolling

### 2025-07-15

- feat(core): enhance list manager manual scrolling with recycled elements

### 2025-07-12

- feat(core): work on virtual scrolling

### 2025-07-10

- feat(core): enhance list manager view port organization

### 2025-07-09

- feat(core): scrollToPage and scrolToIndex functions are proactive, not reactive
- feat(core): enhance api pagination terms and item-size
- chore(rules): add .cursorrules
- feat(components): enhance list component by using feature list-manager
- feat(core): add refactored list manager

### 2025-07-08

- feat(core): list manager pure virtual scrolling management

### 2025-07-07

- feat(test): add collection test
- feat(test): add collection, list and compose tests
- feat(core): modularize collection
- fix(core): scroll and loading synchronisation
- feat(styles): add list component scss definition
- feat(core): add compose features
- feat(components): list initial commit
- feat(core): list manager initial commit
- feat(core): collection initial commit
- fix(core): layout style

### 2025-07-06

- chore(test): add layout system tests and benchmarks
- feat(core): add optimized layout system

### 2025-04-30

- add build script

### 2025-04-30

- initial commit
