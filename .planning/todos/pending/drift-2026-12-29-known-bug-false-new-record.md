# An equal distance is announced as a new record

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D10

## Evidence

`index.html:1042-1043`: `distM > best` compares a fraction with a floored best, so 321.4 m beats 321 m. Check: `tests/game-core.test.mjs:33`, still `BUG` today.

## Why it matters

The result screen shows a record that did not change.

## Suggested fix

Compare `Math.floor(distM) > best`.
