# The inlined analytics is not compared with its canonical file

Priority: low
Source: `.planning/audits/drift-2027-01-01.md` E4, narrowed 2027-01-01

## Evidence

`tests/shared-parts.test.mjs` now covers the behaviour of dawn-lang and dawn-analytics. Nothing yet compares the inlined module with the canonical file; they were equal at v1.5.0 on 2027-01-01.

## Why it matters

The inline copy can fall behind the canonical module with every suite still green.

## Suggested fix

Run the canonical repo's own `scripts/check-inline.mjs` against `index.html`, or pin the module's hash as the focus-lock and game-chrome suites do.
