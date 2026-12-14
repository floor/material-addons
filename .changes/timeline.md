Section: Added

**Timeline.** Add `createTimeline` and `<m-timeline>`: a read-only chronological event list with stable event ids, native `<ol>` and `<time>` semantics, locale-aware date text and caller-provided event content. Events order by date (ascending by default, equal timestamps keep the caller's order), invalid dates are dropped, and the list wraps responsively. Updates replace the events and patch options without emitting events.
