# One unused constant and three unused CSS classes

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D12

## Evidence

`index.html:447` `floodGain` is never read (`CFG.floodGain` has no use in the page or tests). `.sr` (`index.html:51`), `.pill.warn` (`index.html:55`, `index.html:224`) and `.rule .jp` (`index.html:172`) match no markup or script.

## Why it matters

`floodGain` looks like a tuning value; changing it does nothing. The header comment says every printed number comes from CFG.

## Suggested fix

Delete all four. Keep the `warnblink` keyframes: `.meter.close` uses them (`index.html:112`).
