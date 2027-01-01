# The theme switch does nothing when its library does not load

Priority: low
Source: `.planning/audits/drift-2027-01-01.md` E5

## Evidence

The click handler lives in a module that imports dawn-theme from dawnstudio.app (`index.html:1721-1728`). With that host blocked, `#themeBtn` (`index.html:428`) stays visible, and a click leaves the theme and `aria-checked` unchanged (checked in Chromium). README's icon law gives the glyph lib a fallback for the same failure; the Themes paragraph is silent. `tests/theme.test.mjs` is static and cannot see it.

## Why it matters

A visible control that does nothing, offline or when the shared host is down.

## Suggested fix

Hide the switch until the module has run, and add that case to the theme test.
