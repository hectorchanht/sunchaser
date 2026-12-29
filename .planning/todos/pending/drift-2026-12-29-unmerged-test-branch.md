# Two test suites sit on unmerged remote branches, and `main` has a different audit under the same file name

Priority: high
Source: `.planning/audits/drift-2026-12-29.md` D1

## Evidence

`origin/worktree-coverage-2026-12-28` (6a1a400) holds `tests/publish.test.mjs`, `tests/game-fairness.test.mjs` and its own `.planning/audits/coverage-2026-12-28.md`. `origin/worktree-series-name-guard-main` (510d8aa) stacks the series-name gate on top. Local `main` has a different `coverage-2026-12-28.md` (da3702a) and its own copy of the gate (b2018a6), and is 3 commits ahead of `origin/main`. `git merge-tree --write-tree main origin/worktree-series-name-guard-main` reports 3 conflicts: that audit, `.planning/rulings.md`, `tests/package.json`. Both suites pass at 6a1a400: publish 8/0, game-fairness 36/0.

## Why it matters

The only test of `functions/_middleware.js`, which decides what the public site serves, is not in `main`. Same pitfall as the split recorded at `.planning/audits/coverage-2026-12-14.md:3-6`: two sessions work from different bases.

## Suggested fix

Merge 6a1a400 into `main`: keep both audits (rename one), join the two `npm test` lists, drop the duplicate gate commit. Before any burn, `git fetch` and compare `main` with `origin/main` and the remote branches.
