# Duplicate code grew from 22 to 26 clones: each browser suite carries its own copy of the test harness

Priority: medium
Source: `.planning/audits/drift-2026-12-29.md` D8

## Evidence

`sweep.js repo .` in a clean worktree: `origin/main` b13c027 = 22 clones / 238 lines; `main` 9949117 = 26 / 319. The fleet mark is 22. `sweep.js wave . origin/main HEAD` names four new pairs, all in `tests/game-state.test.mjs`. Largest: `tests/game-flow.test.mjs:28` ≡ `tests/game-state.test.mjs:25` (47 lines). The static server is copied in 9 suites; `KNOWN_BUGS` and `check()` in 5.

## Why it matters

Growth is a defect (conv-582). Once `main` is pushed, the nightly dup-sweep row goes red.

## Suggested fix

Move the server, `check()` and the known-bug report into one `tests/harness.mjs`, or use the runner of `@playwright/test`, which has a web server and expected failures built in.
