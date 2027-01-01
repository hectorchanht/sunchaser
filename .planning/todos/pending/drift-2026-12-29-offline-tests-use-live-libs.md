# Suites that say they stay offline load two live libraries

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D9

**Update 2027-01-01:** the route now lives in `openSeeded` in `tests/harness.mjs`, still blocking only the focus lock. Blocking every lib crashes game-core (waits for `#dgcTab-settings`) and game-paths (sound toggle), so those checks need stubs or a fallback path first.

## Evidence

`tests/game-core.test.mjs:65` says "stay offline: ... falls back to vendor/". The vendored copy was removed in `9a752a7`, and the route at `:66` blocks only the focus lock. The page also loads the glyph and game-chrome libs from dawnstudio.app (`index.html:422`, `:424`). `game-edges.test.mjs:59` and `game-paths.test.mjs:75` do the same. `game-flow.test.mjs:63` and `game-fairness.test.mjs:58` block `https://dawnstudio.app/**` correctly.

## Why it matters

The result depends on the network and on whatever version is live that day.

## Suggested fix

Use the `dawnstudio.app/**` route in all three, and correct the comment. Fixing D8 does this once.
