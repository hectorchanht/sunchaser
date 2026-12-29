# Coverage burn — 2026-12-28

Base: `main` b13c027 (level with `origin/main`).

## Test commands

- `cd tests && npm ci && npm test` runs 7 suites: buttons, indexing, favicon, focus-lock-difficulty,
  game-chrome, popup, icon-law.
- Not in `npm test`, run each: `node tests/game-core.test.mjs`, `game-edges`, `game-flow`, `game-paths`,
  and **new this burn** `node tests/game-state.test.mjs` (about 6 s).
- CI runs only `dawn-publish`; no workflow runs any suite in `tests/`.

## Results

Each file was run directly with `node`; all 12 exit 0.

| Suite | Result |
|---|---|
| buttons, favicon, indexing | pass |
| focus-lock-difficulty | 35 passed |
| game-chrome | 54 passed |
| popup | 142 passed |
| icon-law | 53 passed |
| game-core | 62 passed, 3 known bugs |
| game-edges | 32 passed, 2 known bugs |
| game-flow | 38 passed, 3 known bugs |
| game-paths | 26 passed |
| game-state (new) | 34 passed, 2 known-bug checks (1 root cause); same in 3 consecutive runs |

Mutation check of game-state: 14 one-line breaks of `index.html` in a temp copy, 13 turned it red.
The survivor (dash allowed below its stamina cost) is caught by `game-core`.

## What the new suite covers (previously untested)

75 seeded random players over 3 tiers, checking state, HUD and save at every step · the `frame()` loop
(stall clamp, hit-stop, slow motion) · HUD meter values and warning colours · Space after clicking a HUD
button · spending while paused · two open tabs · tester unlock across reload and language change.

## Bug found (not fixed, product code untouched)

**An old tab wipes progress made in a newer one.** `loadSave()` runs once at page load and `saveGame()`
writes that tab's whole in-memory save. Tab A open, tab B sets a 900 m record and gets the starter pack;
A then ends a 100 m run: stored best becomes 100 m in both stores, and the pack, 3 refills, skin and 157
shards are gone. Any later `saveGame()` in A does the same.
Fix direction: re-read the stored save before a write and merge (highest record wins; balance and items
as changes, not totals), or reload `SAVE` on the `storage` event while no run is active.

Both checks assert the correct behaviour and sit in `KNOWN_BUGS` in `tests/game-state.test.mjs`
(print `BUG`, exit 0); drop them from the list once fixed.

## Known bugs still open from earlier burns (8 checks)

- core: corrupt save JSON loses the legacy best record (2 checks); equal floored distance flagged as a record
- edges: Dash button after a canvas tap also jumps; Jump button after a touch to its left also dashes
- flow: old game-over plaque covers a quick restart; blank title after quitting within 300 ms;
  rotation leaves obstacles at the old ground height

## Still untested

pixel output of `render()` · audio timbre / timing · real-device touch and install flow.
