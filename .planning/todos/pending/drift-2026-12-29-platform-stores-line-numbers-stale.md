# All five line references in platform-stores.json are stale

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D10

## Evidence

`platform-stores.json` was written at `ef4d689` (2026-12-19). It lists `zhuri_lang` at 613, `zhuri_save_v1` at 827, `zhuri_best_m` at 828, `zhuri_best_shards` at 829 and `zhuri_difficulty` at 1542. In `index.html` they are now read or written at 517/644, 829/858, 837/859, 838/860 and 469/1592. The store names themselves are still correct.

## Why it matters

A reviewer following the reference lands on unrelated code.

## Suggested fix

Re-draft with the command named in the file's `_doc`, or drop line numbers and keep the store name.
