# A stale tab wipes progress saved by a newer one

Priority: high
Source: `.planning/audits/drift-2027-01-01.md` E1

## Evidence

`loadSave()` runs once at page load (`index.html:866`) and `saveGame()` writes that tab's whole in-memory save (`index.html:869-877`). Tab A open, tab B sets a better record and takes the starter pack, A ends a short run: the record drops to A's and the pack, refills and skin are gone. Reproduced 2027-01-01 by running `tests/game-state.test.mjs` from commit `da3702a` against this tree: 2 checks print BUG. The bug was found on 2026-12-28 but only in that unmerged branch's audit, so it was never filed here.

## Why it matters

A player loses a record and owned items with no message.

## Suggested fix

Before a write, re-read the stored save and merge it (highest record wins; balance and items as changes, not totals). `index.html:1726` already listens to `storage` for the theme, the same event can refresh an idle tab's save.
