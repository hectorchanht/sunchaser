# Uncancelled timers show or hide a plaque in the wrong state

Priority: medium
Source: `.planning/audits/drift-2026-12-29.md` D3

## Evidence

Two bugs, one cause: a bare `setTimeout` that a state change never cancels. (a) `gameOver()` opens `#ovOver` after 650 ms (`index.html:1056`), so a quick restart is covered by the old plaque. (b) `hideOv()` hides after 300 ms (`index.html:1021`), so quitting inside that time leaves no start plaque. Reproduced today: `tests/game-flow.test.mjs:26-27`. Open since 2026-12-21. `cerLater` (`index.html:1065`) already exists as a cancellable timer for the ceremony.

## Why it matters

(a) hides a live run behind a plaque. (b) leaves a blank screen, but is rare by hand.

## Suggested fix

Schedule (a) with `cerLater` or return when `state !== "over"`; cancel the pending hide in (b) when the overlay is shown. Remove both names from `KNOWN_BUGS`.
