# Overlay timers are not cancelled: the old result covers a new run, and a fast quit leaves a blank title

Priority: medium
Source: `.planning/audits/drift-2026-12-29.md` D6

## Evidence

`index.html:1056` (650 ms, shows `#ovOver`) and `index.html:1021` (300 ms, hides an overlay). `startRun()` cancels neither. Checks: `tests/game-flow.test.mjs:25-29`, still `BUG` today.

## Why it matters

A quick restart runs behind the result plaque, so the player loses a run they cannot see.

## Suggested fix

Keep the timer ids and clear them when the state changes.
