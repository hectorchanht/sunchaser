# The tester redeem box is an inline copy shared by at least three games

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D11

## Evidence

`index.html:1704` onward holds the DAWN TESTER UNLOCK style and script. The first lines of its `mount()` are byte-identical in `beastbrawl/index.html` and `nightwatcher/index.html`; the visible differences are the language key and a margin. dup-sweep does not scan HTML, so this is not in its count. `tests/buttons.test.mjs:16-17` exempts it as "the shared redeem snippet", but the page loads no shared file for it. I found no such library at the two dawnstudio.app/lib URLs I guessed; the lib list itself was not readable.

## Why it matters

A fix to the box must be repeated per game, unlike the lock, glyphs and chrome, which load by URL.

## Suggested fix

Check the dawn-studio repo for an existing redeem lib. If none, publish one the same way as `dawn-focus-lock` and load it by URL, with the language key as an option.
