# A corrupt v1 save wipes the player's best record

Priority: high
Source: `.planning/audits/drift-2026-12-29.md` D1

## Evidence

`loadSave()` reads the legacy keys (`index.html:837-838`) inside the same `try` as `JSON.parse` of the v1 save (`index.html:831`). A corrupt value throws first, best becomes 0, and the next `saveGame()` writes 0 over `zhuri_best_m` (`index.html:859`). The comment at `index.html:836` promises the opposite: "legacy keys are never discarded". Reproduced today: `tests/game-core.test.mjs:31-32` prints BUG twice. Open since 2026-12-07 (`.planning/audits/coverage-2026-12-07.md`).

## Why it matters

Permanent loss of player progress, and the only backup copy is destroyed too.

## Suggested fix

Parse the v1 save in its own try/catch, then always read the legacy keys. Remove the two names from `KNOWN_BUGS`.
