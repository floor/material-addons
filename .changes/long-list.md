Section: Added

**Long list.** Add `createLongList` and `<m-long-list>`: a virtualized list on `vlist` for very large collections. Rows are keyed by caller ids and optional section names become native heading rows; the rendered window stays bounded on large fixtures. One tab stop moves a keyed focus with the arrow, Home, End and Page keys, skipping headings; focus stays on the same row across updates, reorders and row recycling while scrolling. Rows expose list item position and size for the whole collection, and the component emits no custom events.
