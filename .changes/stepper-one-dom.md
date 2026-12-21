Section: Breaking changes

**Stepper one-DOM layout and container-query auto orientation (PR 2 of stepper rebuild).** Each step `<li>` now holds its header, connector and panel permanently (CSS Grid with `display: contents` on `<li>` for horizontal, flex column for vertical), inactive panels are marked `inert`, step content fills lazily when first shown, and `orientation: "auto"` switches to vertical below `600px` via `@container (max-width: 599px)` instead of a `ResizeObserver`.

| Removed | Use instead |
|---|---|
| `autoBreakpoint` option and `auto-breakpoint` attribute | `orientation: "auto"` (fixed `600px` container query) |
| `orientationchange` event | CSS container query (`@container`) |
| `getResolvedOrientation()` method | CSS layout (`orientation: "auto"` switches below `600px`) |
