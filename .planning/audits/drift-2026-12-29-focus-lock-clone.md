# Drift and pitfall sweep: 2026-12-29

Kept for the record: written in the clone `sunchaser-focus-lock` and merged on 2027-01-01. Its todo files were not kept, because
every open finding is filed from the audits of 2026-12-29 to 2027-01-02 under another name.

First drift sweep of this repo. Base: local `main` 9949117, 3 commits ahead of `origin/main` b13c027.
Product code was not changed. Each finding has a todo, `.planning/todos/pending/drift-2026-12-29-*.md`, with the suggested fix.

## Findings

### D1 (high): Two test suites sit on unmerged remote branches, and `main` has a different audit under the same file name

- Evidence: `origin/worktree-coverage-2026-12-28` (6a1a400) holds `tests/publish.test.mjs`, `tests/game-fairness.test.mjs` and its own `.planning/audits/coverage-2026-12-28.md`. `origin/worktree-series-name-guard-main` (510d8aa) stacks the series-name gate on top. Local `main` has a different `coverage-2026-12-28.md` (da3702a) and its own copy of the gate (b2018a6), and is 3 commits ahead of `origin/main`. `git merge-tree --write-tree main origin/worktree-series-name-guard-main` reports 3 conflicts: that audit, `.planning/rulings.md`, `tests/package.json`. Both suites pass at 6a1a400: publish 8/0, game-fairness 36/0.
- Impact: The only test of `functions/_middleware.js`, which decides what the public site serves, is not in `main`. Same pitfall as the split recorded at `.planning/audits/coverage-2026-12-14.md:3-6`: two sessions work from different bases.
- Todo: `drift-2026-12-29-unmerged-test-branch.md`

### D2 (high): A corrupt save wipes the player's best record

- Evidence: `index.html:826-843`: the legacy keys are read in the same `try` as `JSON.parse`, so a parse error skips them; the next `saveGame()` (`index.html:855-862`) writes 0 over them. Checks: `tests/game-core.test.mjs:30-34`, still `BUG` today. First reported in `.planning/audits/coverage-2026-12-07.md`.
- Impact: Data loss. The comment at that spot says legacy records "are never discarded", which is false in this case.
- Todo: `drift-2026-12-29-corrupt-save-wipes-record.md`

### D3 (high): An old tab wipes progress made in a newer tab

- Evidence: `index.html:851` loads the save once per page; `saveGame()` (`index.html:855-862`) writes the whole in-memory copy. There is no `storage` listener. Checks: `tests/game-state.test.mjs:23-26`, still `BUG` today.
- Impact: Data loss: record, starter pack, items and shards.
- Todo: `drift-2026-12-29-stale-tab-overwrites-save.md`

### D4 (medium): CI runs no test, and `npm test` skips 5 of the 13 suites

- Evidence: `.github/workflows/dawn-publish.yml` is the only workflow and only checks publishing. `tests/package.json:6` omits game-core, game-edges, game-flow, game-paths and game-state. All 13 pass today. The gap was noted in the 12-21 and 12-28 coverage audits and never filed.
- Impact: Every push to `main` deploys (`README.md:9`), so a break in the core loop, saves or the series-name ruling reaches players with no red check.
- Todo: `drift-2026-12-29-ci-and-npm-test-skip-suites.md`

### D5 (medium): On-screen Jump and Dash replay an earlier canvas touch

- Evidence: `index.html:1503-1512` and `index.html:1528`: the buttons stop `touchstart`, so the document handler keeps the old start point, but `touchend` still reaches it. Checks: `tests/game-edges.test.mjs:26-29`, still `BUG` today.
- Impact: One tap can do two moves, and the extra dash costs stamina on a phone, the main device.
- Todo: `drift-2026-12-29-known-bugs-touch-replay.md`

### D6 (medium): Overlay timers are not cancelled: the old result covers a new run, and a fast quit leaves a blank title

- Evidence: `index.html:1056` (650 ms, shows `#ovOver`) and `index.html:1021` (300 ms, hides an overlay). `startRun()` cancels neither. Checks: `tests/game-flow.test.mjs:25-29`, still `BUG` today.
- Impact: A quick restart runs behind the result plaque, so the player loses a run they cannot see.
- Todo: `drift-2026-12-29-known-bugs-overlay-timers.md`

### D7 (medium): The README ship command does not exist on this Mac and does not match how the repo is changed

- Evidence: `README.md:11`, `README.en.md:11`: `~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py`. Neither path exists here; agent-board `docs/runbooks/scope-gate.md:56` says the script belongs to the Muse VM. Recent commits edit `index.html` in this repo and push with git.
- Impact: An agent following the README fails here. On the VM, a push from an old dist folder may overwrite newer edits; the script itself was not available to check this.
- Todo: `drift-2026-12-29-readme-pipeline-vm-only.md`

### D8 (medium): Duplicate code grew from 22 to 26 clones: each browser suite carries its own copy of the test harness

- Evidence: `sweep.js repo .` in a clean worktree: `origin/main` b13c027 = 22 clones / 238 lines; `main` 9949117 = 26 / 319. The fleet mark is 22. `sweep.js wave . origin/main HEAD` names four new pairs, all in `tests/game-state.test.mjs`. Largest: `tests/game-flow.test.mjs:28` ≡ `tests/game-state.test.mjs:25` (47 lines). The static server is copied in 9 suites; `KNOWN_BUGS` and `check()` in 5.
- Impact: Growth is a defect (conv-582). Once `main` is pushed, the nightly dup-sweep row goes red.
- Todo: `drift-2026-12-29-dup-code-test-harness.md`

### D9 (low): `npm run test:live` rewrites two committed screenshots

- Evidence: `tests/focus-lock-difficulty.test.mjs:191-198` writes `tests/screenshots/live-*.png`. Both files are tracked; `.gitignore:2` ignores only `local-*`. Today's live run left both modified (restored).
- Impact: A check that should only read leaves the checkout dirty, which other sessions read as someone's work.
- Todo: `drift-2026-12-29-live-tests-rewrite-screenshots.md`

### D10 (low): An equal distance is announced as a new record

- Evidence: `index.html:1042-1043`: `distM > best` compares a fraction with a floored best, so 321.4 m beats 321 m. Check: `tests/game-core.test.mjs:33`, still `BUG` today.
- Impact: The result screen shows a record that did not change.
- Todo: `drift-2026-12-29-known-bug-false-new-record.md`

### D11 (low): Rotating mid-run leaves obstacles and shards at the old ground height

- Evidence: `index.html:696-702` moves `groundY`; objects already spawned keep their absolute `y`. Check: `tests/game-flow.test.mjs:28`, still `BUG` today.
- Impact: Obstacles float or fall off screen until they scroll away.
- Todo: `drift-2026-12-29-known-bug-rotation-ground.md`

### D12 (low): One unused constant and three unused CSS classes

- Evidence: `index.html:447` `floodGain` is never read (`CFG.floodGain` has no use in the page or tests). `.sr` (`index.html:51`), `.pill.warn` (`index.html:55`, `index.html:224`) and `.rule .jp` (`index.html:172`) match no markup or script.
- Impact: `floodGain` looks like a tuning value; changing it does nothing. The header comment says every printed number comes from CFG.
- Todo: `drift-2026-12-29-dead-config-and-css.md`

### D13 (low): `platform-stores.json` points at old line numbers

- Evidence: It lists `index.html:613, 827, 828, 829, 1542`. Those keys are now defined at `index.html:512, 820, 819, 819, 459` and written at 644, 858, 859, 860, 1592. The gate still passes with 0 violations, because it treats the field as informational.
- Impact: The references mislead a reader and shift with each edit.
- Todo: `drift-2026-12-29-platform-stores-stale-lines.md`

### D14 (low): The internal store declaration is published on the live site

- Evidence: `_routes.json:20` allowlists `/platform-stores.json`; live answers 200. `dawn-design-eval.json`, a similar internal file, answers 404. `dawn-publish.json` has an empty `private` list.
- Impact: It names internal tools and conventions. No secret is in it. The allowlist (a4efa08) exists to keep repo-only files off the site.
- Todo: `drift-2026-12-29-platform-stores-public.md`

### D15 (low): `.planning/rulings.md` lists one ruling, and the repo has no CLAUDE.md

- Evidence: `.planning/rulings.md:5` covers only the series name. The icon law (conv-1771), buttons (conv-676), popups (conv-679), focus lock (`index.html:1601`) and chrome (`index.html:1624`) have rulings and tests but no row. No `CLAUDE.md` or `AGENTS.md` is tracked.
- Impact: An agent has no single place that says which suite to run, that `main` deploys at once, or which rulings bind.
- Todo: `drift-2026-12-29-rulings-index-incomplete.md`

### D16 (low): Seven merged worktrees remain and distort scans of the main checkout

- Evidence: `git worktree list`: five `coverage-burn-*`, `design-lint-t3-t7-t11-t12` and `jadefall-series-guard`. All are clean and merged into `main`, as is branch `game-chrome-t21`. The dup sweep from the main checkout counts them: 125 clones / 10,089 lines instead of 26 / 319.
- Impact: A sweep run from the usual folder gives a false figure.
- Todo: `drift-2026-12-29-merged-worktrees-left.md`

## Duplicate code (conv-582)

`node /Users/muse/agent-board/tools/dup-sweep/sweep.js repo .`, run in a clean worktree of `main` 9949117:

- clones: **26**
- duplicatedLines: **319** of 2,273 scanned

No earlier drift audit exists, so these are the figures the next one compares with. Against `origin/main` (22 / 238) they are
growth, filed as D8. The sweep does not scan HTML, so `index.html` is not covered. The game loads the shared focus lock,
glyph and chrome libs by URL; no vendored copy of them was found.

## Checks run

- Local: all 13 suites in `tests/` exit 0. The known-bug checks still print `BUG`: core 3, edges 2, flow 3, state 2 (10 checks, 7 causes: D2, D3, D5, D6, D10, D11).
- Live: `buttons`, `focus-lock-difficulty`, `game-chrome`, `popup` and `icon-law` pass with `--live`.
- The live page is identical to `index.html` on `main`.
- Live 404 as intended: `/README.md`, `/.planning/rulings.md`, `/tests/package.json`.
- No test is broken. No entry in `KNOWN_BUGS` has started to pass.
- No `TODO`, `FIXME`, `HACK` or `XXX` marker in the repo.

## Claims that hold

- README test commands for icon law, buttons and popups exist and pass, locally and live.
- README on popups: `OVERLAY_CLOSE` covers the pause and tab plaques; title and result carry `data-must-answer` (`index.html:327`, `index.html:352`, `index.html:1685`).
- README on buttons: the listed colours and shapes match the `.btn` block (`index.html:59-97`).
- `.planning/rulings.md`: the series-name gate passes, and CI does not run it, as stated.

## Observations, not filed

- The glyph lib is requested as `?v=1.5.0` while the live lib is 1.13.0. The query only avoids an old cached copy, and `index.html:491` checks that the needed ids exist, so it works. The focus-lock and chrome scripts have no such query or check; no failure was seen.
- The sound setting is not saved (`index.html:657`), so mute is lost on reload. Noted on 12-14; a product choice.

## Not checked

`gh-push-dist.py` (on the VM), the Cloudflare Pages settings, and real devices.
