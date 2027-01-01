# The language carrier and the inlined analytics have no test

Priority: low
Source: `.planning/audits/drift-2027-01-01.md` E4

## Evidence

`8386daf` loads dawn-lang (`index.html:302`) and `cffe448` inlines dawn-analytics (`index.html:1803-2185`). No file in `tests/` mentions either. Both are right today: `?lang=en` opens in English and the language button updates `dawn-lang` (checked in Chromium), and the inlined module equals the canonical file at v1.5.0 (string comparison). The focus-lock and game-chrome libs do have an MD5 check.

## Why it matters

The inline copy can fall behind the canonical module, or the script tag can be lost, with every suite still green.

## Suggested fix

Add one suite on the shared harness (see the harness todo): the language hop in and out, analytics equal to the canonical file, and no analytics start off the live host.
