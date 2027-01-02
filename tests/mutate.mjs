// Mutation check: does a suite notice when the page breaks? Applies one small break at a time to a temp copy of the
// site, runs the suite on it (SUNCHASER_ROOT), and expects red. Product files are never touched.
//
//   node tests/mutate.mjs                 every suite listed below
//   node tests/mutate.mjs shared-parts    one suite
//   node tests/mutate.mjs shared-parts 1/4   every 4th of its breaks: start 1/4 to 4/4 side by side to finish sooner
//
// New suite: add its breaks to MUTATIONS as [name, text in index.html, replacement].
// Exit 1 = a break survived (the suite missed it) or its text is no longer in index.html (update the entry).
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MUTATIONS = {
  "game-road": [
    ["spawner: birds fly at knee height", "groundY - 86 - Math.random()*30", "groundY - 40 - Math.random()*30"],
    ["spawner: rocks too tall to clear", ': (kind==="thorn" ? 42 : 38)', ': (kind==="thorn" ? 42 : 420)'],
    ["spawner: arcs out of reach", "var baseY = groundY - 60 -", "var baseY = groundY - 460 -"],
    ["jump: no second jump in the air", "P.jumps < 2", "P.jumps < 1"],
    ["jump: too weak", "jumpV: 920", "jumpV: 420"],
    ["result: wrong cause printed", 'cause === "flood" ? d.overFloodT', 'cause !== "flood" ? d.overFloodT'],
    ["result: a tab hides the plaque for good", "  PANEL = key || null;", '  PANEL = key || null; el("ovOver").classList.add("hidden");'],
    ["result: labels ignore a new language", "  labelIcons();\n  buildRules();", "  buildRules();"],
  ],
  "game-edges": [
    ["spawner: obstacles packed too close", "(340 + Math.random()*300) / speedPx() + 0.35", "(150 + Math.random()*300) / speedPx()"],
    ["pause plaque rounds the distance up", "var m = Math.floor(distM), left", "var m = Math.round(distM), left"],
    ["a hidden tab does not pause", "if(document.hidden && state===\"run\") togglePause();", ""],
  ],
  "kit-controls": [
    ["picker: a choice is not applied", 'addEventListener("change", function(e){\n  if(', 'addEventListener("x", function(e){\n  if('],
    ["picker: the checked tier is not the saved one", "r.checked = r.value === DIFF;", ""],
    ["picker: three groups, three Tab stops", 'name="diff" value="hard"', 'name="diff2" value="hard"'],
    ["picker: the run does not take the keys back", 'if(at && at.closest(".diffseg")) at.blur();', ""],
    ["picker: keys on a radio reach the game", 'if(on && on.closest("input,textarea")) return;', ""],
    ["picker: kit not loaded", '<link rel="stylesheet" href="https://dawnstudio.app/lib/dawn-components/v2/components.css">', ""],
    ["picker: the chosen tier looks like the others", ".btn-seg:has(:checked){ background:var(--bronze);", ".btn-seg:has(:checked){"],
    ["picker: no ring on the focused tier", ".btn-seg:has(:focus-visible){ outline:2px solid", ".btn-seg:has(:focus-visible){ outline:0 solid"],
    ["picker: the group has no name", 'role="radiogroup" data-ia="diffLab"', 'role="radiogroup"'],
    ["picker: a tier has no name", 'value="hard" data-ia="diffHard"', 'value="hard"'],
    ["the kit takes the other buttons' focus ring", ":where(:focus-visible){ outline:revert; }", ""],
  ],
  "shared-parts": [
    ["analytics: host gate removed", " && location.hostname === 'sunchaser.dawnstudio.app') DA.init", ") DA.init"],
    ["analytics: Do-Not-Track ignored", "if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return true;", ""],
    ["analytics: opt-out flag ignored", "if (lsGet(lsOff()) === '1') return true;", ""],
    ["analytics: request IP kept", "$ip: '0.0.0.0',", ""],
    ["analytics: reserved props allowed", " && k.charAt(0) !== '$'", ""],
    ["analytics: e-mail not scrubbed", "'[email]'", "'$&'"],
    ["analytics: no error limit", "if (state.errorsSent >= state.errorLimit) return;", ""],
    ["analytics: reset keeps the ID", "state.anonId = uuid();\n    lsSet", "lsSet"],
    ["analytics: session_end lost", "window.addEventListener('pagehide', endSession);", ""],
    ["analytics: no fetch fallback", "fetch(url, { method: 'POST'", "void (url, { method: 'POST'"],
    ["analytics: wrong game slug", "game: 'sunchaser'", "game: 'nighthunt'"],
    ["lang: script tag lost", '<script src="https://dawnstudio.app/lib/dawn-lang/v1/dawn-lang.js" data-langs="zh,en,ja,ko" data-key="zhuri_lang"></script>', ""],
    ["lang: wrong storage key", 'data-key="zhuri_lang"', 'data-key="sun_lang"'],
    ["lang: Japanese dropped", 'data-langs="zh,en,ja,ko"', 'data-langs="zh,en,ko"'],
    ["theme: other tab ignored", 'e.key === "dawn-theme"', 'e.key === "x"'],
    ["theme: aria-checked stale", "THEME); show(); });\naddEvent", "THEME); });\naddEvent"],
  ],
};

const TESTS = dirname(fileURLToPath(import.meta.url)), ROOT = join(TESTS, "..");
const suites = process.argv[2] ? [process.argv[2]] : Object.keys(MUTATIONS);
const [part, parts] = (process.argv[3] || "1/1").split("/").map(Number);
if (!(part >= 1 && part <= parts)) throw new Error("the part must look like 1/4");
const html = readFileSync(join(ROOT, "index.html"), "utf8");
const site = mkdtempSync(join(tmpdir(), "sunchaser-mutate-"));
let bad = 0;
try {
  cpSync(ROOT, site, { recursive: true, filter: (f) => f === ROOT || ![".git", ".claude", ".planning", "tests"].includes(basename(f)) });
  for (const suite of suites) {
    if (!MUTATIONS[suite]) throw new Error(`no mutations listed for ${suite}`);
    const run = () => spawnSync("node", [join(TESTS, suite + ".test.mjs")], { env: { ...process.env, SUNCHASER_ROOT: site }, encoding: "utf8" });
    writeFileSync(join(site, "index.html"), html);
    if (run().status !== 0) throw new Error(`${suite} is red on the unbroken page; fix that first`);
    for (const [name, from, to] of MUTATIONS[suite].filter((_, i) => i % parts === part - 1)) {
      if (!html.includes(from)) { bad++; console.log("  STALE    " + name); continue; }
      writeFileSync(join(site, "index.html"), html.split(from).join(to));
      const r = run(), hit = r.stdout.split("\n").find((l) => l.startsWith("  FAIL"));
      // red must come from a check; a crash or timeout proves nothing
      if (r.status && hit) console.log("  red      " + name); else { bad++; console.log((r.status ? "  CRASHED  " : "  SURVIVED ") + name); }
    }
  }
} finally { rmSync(site, { recursive: true, force: true }); }
console.log(bad ? `\n${bad} to look at` : "\nevery break was noticed");
process.exit(bad ? 1 : 0);
