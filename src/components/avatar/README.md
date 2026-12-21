# Avatar

Use an image, a monogram, or an icon. The small, medium, and large sizes draw a 24, 30, or 40 px shape. A button or link has a target of at least 48 × 48 px. `supportingText` describes the avatar, and `ariaLabel` overrides its accessible name. Set `decorative` when the surrounding content already names it.

<!-- example: run, shows "Ada Lovelace" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createAvatar } from 'material-addons/components/avatar';

const avatar = createAvatar({
  variant: 'text',
  text: 'AL',
  label: 'Ada Lovelace',
  supportingText: 'Editor',
  badge: { variant: 'large', label: 3 },
});
document.body.append(avatar.element);
```

Pass trusted markup or an element as factory `content`. For `<m-avatar>`, place image or icon markup in the default slot and import the avatar's shadow styles before calling `defineAvatar()`.

<!-- example: fragment -->
```html
<m-avatar variant="text" text="AL" label="Ada Lovelace" supporting-text="Editor"></m-avatar>
```

<!-- example: fragment -->
```javascript
import 'material-addons/elements/css/avatar';
import { defineAvatar } from 'material-addons/elements/avatar';

defineAvatar();
```

Set `href` for a link. In the factory, pass `onClick` for a native button. On the element, register a direct `click` listener after `defineAvatar()` to make it a button. A disabled avatar blocks activation. The badge uses Material's badge; `placement` uses logical corners and follows writing direction.

| Framework | Import | Component | Click handler |
| --- | --- | --- | --- |
| React | `material-addons/react` | `Avatar` | `onClick` |
| Vue | `material-addons/vue` | `MAvatar` | `@click` |
| Svelte 5 | `material-addons/svelte` | `Avatar` | `onclick` |
| Solid | `material-addons/solid` | `Avatar` | `onClick` |

The adapters register the client element and shadow styles. Each framework entry exports `AvatarElementEventMap`. Click handlers receive a native `MouseEvent`.

## Avatar group

Show a compact list of people with `createAvatarGroup`. Each visible avatar keeps its person's name for assistive technology. The overflow indicator shows how many people are hidden, with an accessible count such as "2 more people."

<!-- example: run, shows "+1" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createAvatarGroup } from 'material-addons/components/avatar';

const team = createAvatarGroup({
  label: 'Release team',
  maxVisible: 2,
  items: [
    { name: 'Ada Lovelace' },
    { name: 'Grace Hopper' },
    { name: 'Katherine Johnson' },
  ],
});
document.body.append(team.element);
```

By default the group shows up to four people. Pass a non-negative integer for `maxVisible`. An item can supply an image URL as `src` or override its initials. Failed images fall back to initials. Call `destroy()` to remove the group and release its avatars.

## Size

Production CI measures each artifact separately at gzip level 9. Material dependencies and framework runtimes are external.

| Artifact | Gzip | Spec estimate |
| --- | ---: | ---: |
| Factory | 2,592 B | 1,200 B |
| Client element | 1,141 B | 500 B |
| Compiled stylesheet | 1,244 B | 800 B |
| Combined | 4,977 B | 2,500 B |
