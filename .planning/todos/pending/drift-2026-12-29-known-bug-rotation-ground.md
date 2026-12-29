# Rotating mid-run leaves obstacles and shards at the old ground height

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D11

## Evidence

`index.html:696-702` moves `groundY`; objects already spawned keep their absolute `y`. Check: `tests/game-flow.test.mjs:28`, still `BUG` today.

## Why it matters

Obstacles float or fall off screen until they scroll away.

## Suggested fix

Shift existing objects by the change in `groundY`.
