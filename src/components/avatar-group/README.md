## Avatar group

Show a compact list of people with the Avatar factory. Each visible avatar keeps its person's name for assistive technology. The overflow indicator shows how many people are hidden, with an accessible count such as “2 more people.”

<!-- example: run, shows "+1" -->
```javascript
import 'material/styles';
import 'material-addons/styles';
import { createAvatarGroup } from 'material-addons/components/avatar-group';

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
