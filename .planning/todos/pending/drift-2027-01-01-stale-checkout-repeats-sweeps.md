# A stale main checkout makes the board repeat finished sweeps

Priority: medium
Source: `.planning/audits/drift-2027-01-01.md` E7

**Update 2027-01-02 (F2 in `.planning/audits/drift-2027-01-02.md`):** it happened again, and the cause is wider. Three clones on this Mac share this remote (`sunchaser`, `sunchaser-focus-lock`, `sunchaser-visible-affordance`), and `harvest()` treats each folder as its own repo. In this clone the checked-out branch is `visible-affordance`, so updating local `main` changes nothing the board reads. Extra fixes: group repos by remote URL in `harvest()`; keep one clone. Before removing `sunchaser-focus-lock`, save its 2 unpushed commits (9949117, c2f26e4); the findings of c2f26e4 are all filed here by now.

## Evidence

`lastAudit()` in agent-board (`improve.js:107-114`, used at `:130` and `:132-133`) lists `.planning/audits` in the main checkout's working tree. On 2027-01-01 that checkout was at b13c027, 9 commits behind `origin/main`, and held neither drift audit. The sweep was dispatched as "never run" although `origin/main` had two.

## Why it matters

Each repeat costs a full session, and a session that does not fetch first can file duplicate findings or overwrite a good audit.

## Suggested fix

In agent-board: list audits with `git ls-tree origin/<default branch>` after a fetch, and take the newest date from that or the working tree. In this repo: fast-forward the main checkout at the end of every cycle. Before any sweep, run `git fetch` and look in `origin/main:.planning/audits`.
