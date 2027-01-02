# `npm run test:live` rewrites two committed screenshots

Priority: low
Source: `.planning/audits/drift-2027-01-02.md` F3

## Evidence

`tests/focus-lock-difficulty.test.mjs:191-197` writes `tests/screenshots/live-390x844-start.png` and `live-390x844-run-locked.png`. Both are tracked; `.gitignore:2` ignores only `local-*`. Reproduced 2027-01-01.

## Why it matters

A check that should only read leaves the checkout dirty, and other sessions take that for someone's work.

## Suggested fix

Write to an ignored folder unless a flag asks to refresh the evidence.
