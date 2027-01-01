# The test harness is copied into five suites

Priority: medium
Source: `.planning/audits/drift-2026-12-29.md` D8

**Update 2027-01-01:** the five `game-*` suites named below now import `tests/harness.mjs` (27 clones / 335 lines down to 8 / 79). Still to do: `focus-lock-difficulty`, `game-chrome`, `popup` and `icon-law`, which repeat the server and launch code and also need a `--live` mode.

## Evidence

dup-sweep: 27 clones, 335 duplicated lines of 2376. `check()` with `KNOWN_BUGS`, the static server and the browser launch are repeated in `tests/game-core.test.mjs:30-56`, `game-edges.test.mjs:26-52`, `game-paths.test.mjs:25-50`, `game-flow.test.mjs:25-54` and `game-fairness.test.mjs:24-49`. There is no earlier drift audit to compare with, but `origin/main` b13c027 measures 22 clones / 238 lines, and agent-board's dup-sweep state also holds 22 for this repo: `6a1a400` added `game-fairness` as a fifth copy (+5 clones, +97 lines).

## Why it matters

Growth is a defect (conv-582). Every harness fix has to be made five times; D9 shows the copies already differ.

## Suggested fix

Move `check`, the server and `open()` into one `tests/harness.mjs` and import it. For the runner itself, reuse Playwright's own `@playwright/test`: `webServer` for the server and `test.fail()` for known bugs. The fleet's `@dawn-studio/test-kit` already gives `createConfig()` and `expectNoPageErrors()`.
