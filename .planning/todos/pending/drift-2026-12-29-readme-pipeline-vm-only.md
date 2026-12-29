# The README ship command does not exist on this Mac and does not match how the repo is changed

Priority: medium
Source: `.planning/audits/drift-2026-12-29.md` D7

## Evidence

`README.md:11`, `README.en.md:11`: `~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py`. Neither path exists here; agent-board `docs/runbooks/scope-gate.md:56` says the script belongs to the Muse VM. Recent commits edit `index.html` in this repo and push with git.

## Why it matters

An agent following the README fails here. On the VM, a push from an old dist folder may overwrite newer edits; the script itself was not available to check this.

## Suggested fix

Document git push from this repo as the normal route, label the script VM-only, and state whether it replaces the whole tree.
