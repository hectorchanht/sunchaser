# Drift sweep

Drift = docs, rules or config slowly moving away from what the code does.

1. `git fetch`, then read the newest `origin/main:.planning/audits/drift-*.md` and the open todos. The checkout may be stale. Nothing changed since? Recheck, do not redo.
2. In a clean worktree of `origin/main`: `cd tests && npm ci`, then every `*.test.mjs`, and `npm run test:live` (it rewrites two tracked screenshots; restore them). Run a red suite several times before calling it broken.
3. `node tests/unused.mjs` lists dead config and CSS. Check each hit by hand.
4. `node ~/agent-board/tools/dup-sweep/sweep.js repo .`; compare the count with the previous audit.
5. Compare README, `.planning/rulings.md` and `platform-stores.json` with the code, and the live page with `index.html`.
6. Write `.planning/audits/drift-<date>.md`, one todo per new finding, push to `main`, then fast-forward the main checkout.
