Section: Breaking changes

**Avatar ripple, focus ring and avatar-group fold.** Clickable avatars (`href` or `onClick`) now use `material`'s `withRipple` (`material/core/compose`) and `@mixin focus-ring` (`3px` `secondary` ring, `2px` offset) instead of hand-rolled focus styles; plain non-clickable avatars do not mount a ripple. `createAvatarGroup` and its styles move into `avatar`, and the standalone `avatar-group` folder is removed with no alias.

| Today | After |
|---|---|
| `createAvatarGroup(config)` from `material-addons/components/avatar-group` | `createAvatarGroup(config)` from `material-addons/components/avatar` |
| Group custom element tag | none: `<m-avatar-group>` did not exist (`<m-avatar>` is unchanged) |
| `src/styles/components/_avatar-group.scss` (in `material-addons/styles`) | folded into `src/styles/components/_avatar.scss` (`material-addons/styles` and `material-addons/elements/css/avatar`) |
