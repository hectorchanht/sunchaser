# Seven merged worktrees remain and distort scans of the main checkout

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D16

## Evidence

`git worktree list`: five `coverage-burn-*`, `design-lint-t3-t7-t11-t12` and `jadefall-series-guard`. All are clean and merged into `main`, as is branch `game-chrome-t21`. The dup sweep from the main checkout counts them: 125 clones / 10,089 lines instead of 26 / 319.

## Why it matters

A sweep run from the usual folder gives a false figure.

## Suggested fix

Remove them once no session uses them; run the sweep from a clean worktree; have the sweep ignore `.claude/worktrees`.
