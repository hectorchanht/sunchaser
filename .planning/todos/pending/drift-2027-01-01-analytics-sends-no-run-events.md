# Analytics never learns that a run was played

Priority: low
Source: `.planning/audits/drift-2027-01-01.md` E3

## Evidence

The page calls `DA.init` (`index.html:2188`) and no `DA.track` at all outside the module. `startRun()` and `gameOver()` (`index.html:1053`) send nothing, so only session, return-visit and error events exist. The module times `run_start` to `run_end` for its callers, and that code is never reached here.

## Why it matters

A visit and a played run look the same, so the numbers cannot say whether anyone plays.

## Suggested fix

Send `run_start` from `startRun()` and `run_end` from `gameOver()` with the cause and tier. Check the event names against the fleet analytics standard first; that file is not on this Mac.
