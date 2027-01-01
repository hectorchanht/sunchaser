# The browser bar never follows the theme: no theme-color tag

Priority: low
Source: `.planning/audits/coverage-2027-01-01.md`

## Evidence

The head script (`index.html:13`) and the theme module (`index.html:1723`) both set `meta[name="theme-color"]`. `index.html` has no such tag, so neither does anything.

## Why it matters

On phones the browser bar keeps its default colour in both themes, although colours for it were chosen.

## Suggested fix

Add `<meta name="theme-color" content="#171310">` before the head script, and assert its content in the theme part of `tests/shared-parts.test.mjs`.
