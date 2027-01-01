# On-screen Jump / Dash replay the previous canvas touch

Priority: medium
Source: `.planning/audits/drift-2026-12-29.md` D2

## Evidence

`bindBtn` stops `touchstart` from reaching the document (`index.html:1528`) but not `touchend` (`index.html:1529`), so the document handler (`index.html:1508`) computes a gesture from the last canvas touch. Reproduced today: `tests/game-edges.test.mjs:27-28` prints BUG twice. Open since 2026-12-09.

## Why it matters

On a phone, the main platform, one press of Jump can also dash: 8 stamina and the cooldown are spent without the player asking.

## Suggested fix

Set `tsOnControl = true` in the button's touchstart, or stop its touchend too. Remove the two names from `KNOWN_BUGS`.
