// Series-name gate (Hector 2026-11-30, 系列總名定案; commit 3145d47): Sun Chaser is one entry in the
// JadeFall series, so the series name comes first and the game name after, everywhere the name is published.
// Pure fs checks, no deps: node tests/series-name.test.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const NAME = "JadeFall 系列 — 逐日 Sun Chaser";
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok   " : "FAIL ") + msg); if (!cond) fails++; };
const read = (f) => readFileSync(join(root, f), "utf8");
// Comments out first: a commented-out tag must not pass. Exactly one tag: a second one could override it.
const head = read("index.html").replace(/<!--[\s\S]*?-->/g, "").split(/<\/head>/i)[0];
const only = (found, label) => ok(found.length === 1 && found[0] === NAME, `${label} is "${NAME}" (got ${JSON.stringify(found)})`);
const meta = (key) => [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0])
  .filter((t) => new RegExp(`\\b(?:property|name)="${key}"`, "i").test(t))
  .map((t) => t.match(/\bcontent="([^"]*)"/i)?.[1]);

only([...head.matchAll(/<title>([^<]*)<\/title>/gi)].map((m) => m[1].trim()), "<title>");
only(meta("og:title"), "og:title");
only(meta("twitter:title"), "twitter:title");
const manifest = JSON.parse(read("manifest.webmanifest"));
only([manifest.name], "manifest name");
ok(/^JadeFall 系列/.test(manifest.description ?? ""), "manifest description opens with JadeFall 系列");
for (const [file, label] of [["README.md", "**JadeFall 系列"], ["README.en.md", "**JadeFall series"]]) {
  const intro = read(file).split(/^## /m)[0];
  ok(intro.split("\n").some((l) => l.startsWith(label) && l.includes(NAME)), `${file} intro has the series line, led by the series name`);
}
if (fails) { console.error(`series-name gate: ${fails} failure(s)`); process.exit(1); }
console.log("series-name gate: all checks passed");
