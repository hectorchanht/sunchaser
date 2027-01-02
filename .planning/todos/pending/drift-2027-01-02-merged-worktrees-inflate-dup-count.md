# Merged worktrees inflate the duplicate-code count

Priority: low
Source: `.planning/audits/drift-2027-01-02.md` F7

## Evidence

dup-sweep on the folder `~/repos/sunchaser-visible-affordance`: 130 clones / 11027 lines. In a clean worktree: 8 / 79. The older worktrees `coverage-2026-12-28`, `drift-2026-12-29`, `drift-2027-01-01` and `series-name-guard-main` are clean and merged into `origin/main`.

## Why it matters

A sweep run from the usual folder reports growth that is not there.

## Suggested fix

In agent-board: have the sweep's `repo` mode ignore `.claude/worktrees`. Here: remove merged worktrees once no session uses them.
