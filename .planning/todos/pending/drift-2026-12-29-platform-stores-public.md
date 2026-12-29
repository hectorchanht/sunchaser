# The internal store declaration is published on the live site

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D14

## Evidence

`_routes.json:20` allowlists `/platform-stores.json`; live answers 200. `dawn-design-eval.json`, a similar internal file, answers 404. `dawn-publish.json` has an empty `private` list.

## Why it matters

It names internal tools and conventions. No secret is in it. The allowlist (a4efa08) exists to keep repo-only files off the site.

## Suggested fix

Add it to `private` in `dawn-publish.json` and run the shared tool's `sync`.
