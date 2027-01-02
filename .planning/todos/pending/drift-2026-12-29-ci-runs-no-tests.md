# CI runs no test, and `npm test` leaves out four suites

Priority: medium
Source: `.planning/audits/drift-2026-12-29.md` D6

**Update 2027-01-02:** `.github/workflows/theme.yml` now runs the static theme suite, and `npm test` chains 13 of 17 suites. The same four are still missing. The random red in `game-edges` is fixed, so it can be added.

## Evidence

`.github/workflows/dawn-publish.yml` is the only workflow and runs only the publish allowlist check (`:22-30`). `tests/package.json:6` chains 10 of the 14 suites: `game-core`, `game-edges`, `game-paths` and `game-flow` are missing. All three suites that list known bugs are among the missing four, so `npm test` never prints a BUG line. Neither README mentions `npm test`. The omission was already noted in `.planning/audits/coverage-2026-12-21.md` and `coverage-2026-12-28.md`.

## Why it matters

A push to `main` deploys, so a broken game can go live with a green check. The six open bug causes stayed invisible to anyone running `npm test`.

## Suggested fix

Add the four suites to `npm test`, run it in a workflow job (install Playwright chromium), and state the command in both READMEs.
