Section: Added

**Gauge.** Add `createGauge` and `<m-gauge>`: one reading on an explicit bounds scale, drawn as a value arc over a track, with the value, unit, range and optional thresholds printed as visible text. The value uses the primary role and the track a surface-container role, the reading is clamped to the bounds and invalid input shows no reading. The gauge is not interactive; updates replace the reading and patch options without emitting events.
