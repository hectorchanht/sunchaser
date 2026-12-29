# On-screen Jump and Dash replay an earlier canvas touch

Priority: medium
Source: `.planning/audits/drift-2026-12-29.md` D5

## Evidence

`index.html:1503-1512` and `index.html:1528`: the buttons stop `touchstart`, so the document handler keeps the old start point, but `touchend` still reaches it. Checks: `tests/game-edges.test.mjs:26-29`, still `BUG` today.

## Why it matters

One tap can do two moves, and the extra dash costs stamina on a phone, the main device.

## Suggested fix

Stop `touchend` on the buttons too, or clear the stored start point when a button takes the touch.
