# A corrupt save wipes the player's best record

Priority: high
Source: `.planning/audits/drift-2026-12-29.md` D2

## Evidence

`index.html:826-843`: the legacy keys are read in the same `try` as `JSON.parse`, so a parse error skips them; the next `saveGame()` (`index.html:855-862`) writes 0 over them. Checks: `tests/game-core.test.mjs:30-34`, still `BUG` today. First reported in `.planning/audits/coverage-2026-12-07.md`.

## Why it matters

Data loss. The comment at that spot says legacy records "are never discarded", which is false in this case.

## Suggested fix

Parse the v1 save in its own `try`, then read the legacy keys. Remove the two names from `KNOWN_BUGS`.
