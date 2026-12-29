# `npm run test:live` rewrites two committed screenshots

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D9

## Evidence

`tests/focus-lock-difficulty.test.mjs:191-198` writes `tests/screenshots/live-*.png`. Both files are tracked; `.gitignore:2` ignores only `local-*`. Today's live run left both modified (restored).

## Why it matters

A check that should only read leaves the checkout dirty, which other sessions read as someone's work.

## Suggested fix

Write to an ignored folder unless a flag asks to refresh the evidence.
