# Coverage burn

1. Read the newest `.planning/audits/coverage-*.md` ("Still untested") and the open todos.
2. `cd tests && npm ci && npm test`, then each `game-*.test.mjs` that is not in `npm test`. Record the counts.
3. Add a suite that imports `tests/harness.mjs`. Assert correct behaviour; list a real bug in `KNOWN_BUGS` and file a todo.
4. Prove the suite bites: add its breaks to `tests/mutate.mjs`, run `node tests/mutate.mjs <suite>`; every line must say `red`.
5. Write `.planning/audits/coverage-<date>.md`, run the dup-sweep, commit.
