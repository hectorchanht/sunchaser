# Analytics shipped without an off switch, a reset or a word in the docs

Priority: medium
Source: `.planning/audits/drift-2027-01-01.md` E2

## Evidence

`cffe448` inlines dawn-analytics and starts it on the live host (`index.html:2188`). The module's own header says "Settings opt-out toggle must call DA.setOptOut(true/false)" (`index.html:1844`), and the Dawn ruling of 2026-11-20 requires a user-resettable ID. Outside the module, nothing in `index.html` calls `DA.setOptOut` or `DA.resetId`, and the Settings tab shows no such control. Neither README mentions analytics. Do-Not-Track does work as an opt-out in the module.

## Why it matters

Players are counted and only a browser-level setting can stop it; the repo breaks a written rule of the module it ships.

## Suggested fix

Add a switch and a reset button to Settings. `nightwatcher/index.html:792` already wires such a switch (`anOpt`); reuse that pattern. Say in both READMEs and on the page what is collected.
