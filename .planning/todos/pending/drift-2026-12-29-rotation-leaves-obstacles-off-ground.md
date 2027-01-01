# Rotating mid-run leaves obstacles at the old ground height

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D4

## Evidence

`resize()` moves `groundY` (`index.html:702`); obstacles and shards keep the absolute `y` from spawn time. Reproduced today: `tests/game-flow.test.mjs:28` (ground at 312, a rock's foot at 675). Open since 2026-12-21.

## Why it matters

Obstacles already on the road are off screen and harmless until they scroll away.

## Suggested fix

Shift `OBS` and `SHARDS` by the change in `groundY`. Remove the name from `KNOWN_BUGS`.
