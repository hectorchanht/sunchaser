// Sun Chaser seam tests — one button source (canon conv-676, fleet design lint T36). No browser, no dependencies.
// Fails if broken:
//   (a) a button, in the markup or built by a script, does not wear .btn
//   (b) a button wears a .btn-* class that has no rule, so it would show without its look
//   (c) a rule outside the .btn family paints a button, by class, id or tag
//   (d) .btn itself takes taps back: buttons in a leaving overlay would then start a run twice
//
//   node tests/buttons.test.mjs [--live | --file other.html]
import { readFileSync } from "node:fs";

const at = process.argv.indexOf("--file");
const html = process.argv.includes("--live")
  ? await fetch("https://sunchaser.dawnstudio.app/", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error("live site answered " + r.status); return r.text(); })
  : readFileSync(at > 0 ? process.argv[at + 1] : new URL("../index.html", import.meta.url), "utf8");

// styled elsewhere on purpose: the shared redeem snippet, the fallback for the shared lock, and the stamina pill (.pill + a tap)
const OTHER = /^(dawnRedeem\w*|btnLock|btnUseStam)$/;
let failed = 0;
const check = (name, bad) => { console.log(`  ${bad.length ? "FAIL" : "ok  "} ${name}${bad.length ? " — " + bad.join("; ") : ""}`); if (bad.length) failed++; };

const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sels: m[1].split(",").map((s) => s.trim()), body: m[2] }));
const split = (s) => (s || "").split(/\s+/).filter(Boolean);
const buttons = [];
for (const [tag] of html.matchAll(/<(?:button\b|\w+\b[^>]*\srole="button"|label\b[^>]*\sclass="[^"]*\bbtn\b)[^>]*>/g)) buttons.push({ id: tag.match(/\sid="([^"]+)"/)?.[1] || "", classes: split(tag.match(/\sclass="([^"]*)"/)?.[1]) });
for (const m of html.matchAll(/(\w+)\s*=\s*document\.createElement\("button"\)/g)) {
  const after = html.slice(m.index, m.index + 300), prop = (p) => after.match(new RegExp(`\\b${m[1]}\\.${p}\\s*=\\s*"([^"]*)"`))?.[1];
  buttons.push({ id: prop("id") || "", classes: split(prop("className")) });
}
const ours = buttons.filter((b) => !OTHER.test(b.id));
const name = (b) => (b.id ? "#" + b.id : "") + b.classes.map((c) => "." + c).join("") || "a button with no class";
const family = (c) => /^btn(-|$)/.test(c);

check(`(a) all ${ours.length} buttons wear .btn`, ours.length < 16 ? [`only ${ours.length} found, the scan is broken`] : ours.filter((b) => !b.classes.includes("btn")).map(name));

const ruled = new Set(rules.flatMap((r) => r.sels.flatMap((s) => [...s.matchAll(/\.(btn[\w-]*)/g)].map((m) => m[1]))));
check("(b) every .btn class in use has a rule", [...new Set(ours.flatMap((b) => b.classes))].filter((c) => family(c) && !ruled.has(c)));

const PAINT = /(^|;)\s*(background(-color|-image)?|border(-(top|right|bottom|left))?(-color|-width|-style)?|box-shadow)\s*:/;
const worn = new Set(ours.flatMap((b) => b.classes).filter((c) => !family(c))), ids = new Set(ours.map((b) => b.id).filter(Boolean));
const stray = [];
for (const { sels, body } of rules) if (PAINT.test(body)) for (const sel of sels) {
  const last = sel.split(/[\s>+~]+/).pop(), own = [...last.matchAll(/\.([\w-]+)/g)].map((x) => x[1]), id = last.match(/#([\w-]+)/)?.[1];
  const placedPaint = own.some(family) && (sel !== last || id || own.some((c) => !family(c) && c !== "pressed"));
  if (placedPaint || ids.has(id) || own.some((c) => worn.has(c)) || (/^button(?![\w-])/.test(last) && !/\.dawn-redeem/.test(sel))) stray.push(sel);
}
check("(c) only the .btn family paints a button", stray);

check("(d) .btn does not switch taps back on", rules.filter((r) => r.sels.includes(".btn") && /pointer-events/.test(r.body)).map((r) => r.sels.join()));

console.log(failed ? `${failed} failed` : "one button source");
process.exit(failed ? 1 : 0);
