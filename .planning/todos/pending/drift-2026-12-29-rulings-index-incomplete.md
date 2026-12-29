# `.planning/rulings.md` lists one ruling, and the repo has no CLAUDE.md

Priority: low
Source: `.planning/audits/drift-2026-12-29.md` D15

## Evidence

`.planning/rulings.md:5` covers only the series name. The icon law (conv-1771), buttons (conv-676), popups (conv-679), focus lock (`index.html:1601`) and chrome (`index.html:1624`) have rulings and tests but no row. No `CLAUDE.md` or `AGENTS.md` is tracked.

## Why it matters

An agent has no single place that says which suite to run, that `main` deploys at once, or which rulings bind.

## Suggested fix

Add the missing rows, and a short CLAUDE.md with the test commands, the deploy rule and a link to the rulings.
