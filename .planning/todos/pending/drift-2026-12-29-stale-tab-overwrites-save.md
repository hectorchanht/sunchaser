# An old tab wipes progress made in a newer tab

Priority: high
Source: `.planning/audits/drift-2026-12-29.md` D3

## Evidence

`index.html:851` loads the save once per page; `saveGame()` (`index.html:855-862`) writes the whole in-memory copy. There is no `storage` listener. Checks: `tests/game-state.test.mjs:23-26`, still `BUG` today.

## Why it matters

Data loss: record, starter pack, items and shards.

## Suggested fix

Re-read and merge before a write, or reload the save on the `storage` event while no run is active.
