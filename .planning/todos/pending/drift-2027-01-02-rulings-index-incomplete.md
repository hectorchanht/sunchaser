# `.planning/rulings.md` lists one ruling of at least six

Priority: low
Source: `.planning/audits/drift-2027-01-02.md` F6

## Evidence

`.planning/rulings.md:5` covers only the series name. Icon law (conv-1771), themes (conv-742), buttons (conv-676), popups (conv-679) and game chrome (conv-482) have a rule and a suite but no row. No `CLAUDE.md` or `AGENTS.md` is tracked.

## Why it matters

No single place tells an agent which rulings bind, which suite guards each, or that a push to `main` deploys at once.

## Suggested fix

Add the missing rows, and a short `CLAUDE.md` with the test commands, the deploy rule and a link to the rulings.
