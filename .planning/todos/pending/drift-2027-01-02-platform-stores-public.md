# The internal store declaration is public

Priority: low
Source: `.planning/audits/drift-2027-01-02.md` F5

## Evidence

`_routes.json` allowlists `/platform-stores.json`; the live site answers 200. `dawn-design-eval.json` answers 404. `dawn-publish.json` has an empty `private` list.

## Why it matters

It names internal tools and conventions. No secret is in it, but the allowlist exists to keep repo-only files off the site.

## Suggested fix

Check that no fleet tool reads it over HTTP, then add it to `private` in `dawn-publish.json` and run the shared tool's `sync`.
