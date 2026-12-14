Section: Added

**Meter.** Add `createMeter` and `<m-meter>`: one static measured reading in a known range, rendered as a native `<meter>` with low/high/optimum bands and a printed value, range and optional unit. A degenerate range falls back to 0–100, an out-of-range reading clamps, and thresholds clamp into the range. Use it for a measurement; the core progress indicators cover task completion. The control is static and emits no events.
