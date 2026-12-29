# CI runs no test, and `npm test` skips 5 of the 13 suites

Priority: medium
Source: `.planning/audits/drift-2026-12-29.md` D4

## Evidence

`.github/workflows/dawn-publish.yml` is the only workflow and only checks publishing. `tests/package.json:6` omits game-core, game-edges, game-flow, game-paths and game-state. All 13 pass today. The gap was noted in the 12-21 and 12-28 coverage audits and never filed.

## Why it matters

Every push to `main` deploys (`README.md:9`), so a break in the core loop, saves or the series-name ruling reaches players with no red check.

## Suggested fix

Add the five suites to `npm test` and a workflow that runs it on push and pull request.
