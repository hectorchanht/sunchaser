# One dead config value and three dead CSS classes

Priority: low
Source: `.planning/audits/drift-2027-01-02.md` F4

## Evidence

`floodGain` (`index.html:462`) is never read in the page or the tests. `.sr` (`:64`), `.pill.warn` (`:68`, `:237`) and `.rule .jp` (`:185`) match no markup or script.

## Why it matters

`floodGain` looks like a tuning value, but changing it does nothing.

## Suggested fix

Delete all four. Keep the `warnblink` keyframes (`:69`): `.meter.close` uses them (`:125`).
