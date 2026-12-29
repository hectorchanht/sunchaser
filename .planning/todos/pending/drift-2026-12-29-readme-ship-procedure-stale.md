# README tells you to ship through a script the repo no longer uses

Priority: medium
Source: `.planning/audits/drift-2026-12-29.md` D7

## Evidence

`README.md:9-11` and `README.en.md:9-11` say a new build ships by exporting an artifact to a dist mirror and running `~/workspace/game-sites/gh-push-dist.py`. On this Mac neither that script nor `~/workspace/venvs/deploy/bin/python` exists. The text dates from the baseline commit `637d12c`; the later `index.html` commits on `main` are described as source edits (for example `818843f`, `c2917f8`, `0531b9d`). Whether the script still exists on another machine was not checked.

## Why it matters

Followed literally, it fails here. Where the script does exist, pushing an old dist over the repo could overwrite newer source edits.

## Suggested fix

Replace the paragraph in both READMEs with: branch, edit, run the tests, merge and push `main`. Keep the "do not direct-upload" line.
