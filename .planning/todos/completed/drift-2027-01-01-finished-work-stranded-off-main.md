# Finished audits and tests stop short of origin/main

Priority: medium
Source: `.planning/audits/drift-2027-01-01.md` E6

## Evidence

On 2027-01-01 local `main` was 3 commits ahead of `origin/main`: `6a1a400`, `510d8aa` and `62a5b6b`, the first drift audit with its 11 todos. The branch `origin/worktree-jadefall-series-guard` still holds `da3702a`, a 34-check suite (`tests/game-state.test.mjs`) plus an audit, merged nowhere. Its audit has the same path as the one in `6a1a400` (`.planning/audits/coverage-2026-12-28.md`) with different content, so a plain merge conflicts. Its other commit, `b2018a6`, was redone as `510d8aa`.

## Why it matters

This sweep was dispatched as "never run" although one had been done three days earlier, and bug E1 stayed unfiled.

## Suggested fix

Bring in `da3702a` with its audit renamed and its setup imported from `tests/harness.mjs`, not pasted. Finish a loop cycle only when `git log origin/main..main` is empty. The commit that carries this audit brings the three local commits along.

## Done

2027-01-01: `da3702a` recovered as `tests/game-state.test.mjs` on the shared harness; its audit is summarised in `.planning/audits/coverage-2027-01-01.md`. Local `main` was level with `origin/main`.
