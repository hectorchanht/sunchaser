# `platform-stores.json` points at old line numbers

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D13

## Evidence

It lists `index.html:613, 827, 828, 829, 1542`. Those keys are now defined at `index.html:512, 820, 819, 819, 459` and written at 644, 858, 859, 860, 1592. The gate still passes with 0 violations, because it treats the field as informational.

## Why it matters

The references mislead a reader and shift with each edit.

## Suggested fix

Use the file name without a line number, or have the declare tool refresh it.
