# The result plaque keeps the cause of the fall in the old language

Priority: low
Source: `.planning/audits/coverage-2027-01-01.md`, second run

## Evidence

`gameOver()` writes `#overKicker`, `#overTitle` and `#deathLine` once, in the language of that moment. `applyLang()` redraws the pause line and the Records tab but not these three. Steps: fall, open Settings over the result, change the language, go back: the button is in the new language, the cause is still in the old one. Check: `tests/game-road.test.mjs`, in `KNOWN_BUGS`.

## Why it matters

A player who changes the language there sees a plaque in two languages until the next fall. No number is wrong.

## Suggested fix

Keep `cause` and the distance in `CER`, move the three lines into a `renderCause()`, and call it from `gameOver()` and, when `state === "over"`, from `applyLang()`. Then remove the name from `KNOWN_BUGS`.
