# An equal distance is announced as a new record

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D5

## Evidence

`gameOver()` compares the raw distance with a floored best: `distM > best` (`index.html:1042`), then stores `Math.floor(distM)` (`index.html:1043`). Best 321, run 321.4 m shows NEW RECORD while best stays 321. Reproduced today: `tests/game-core.test.mjs:33`. Open since 2026-12-07.

## Why it matters

The screen states something false; the file's own rule is "Printed = computed".

## Suggested fix

Compare `Math.floor(distM) > best`. Remove the name from `KNOWN_BUGS`.
