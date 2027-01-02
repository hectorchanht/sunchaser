// Sun Chaser — the difficulty picker works from the keyboard: native radios in the shared kit's segmented control, by URL
// (WAI-ARIA APG: radio group). At 320x568 in dark, light and with a changed accent. Fails if broken:
//   (a) the picker is more than one Tab stop, or that stop is not the chosen tier;
//   (b) an arrow does not move focus and pick, save and apply the next tier, or the focused tier shows no ring;
//   (c) a key pressed on the picker reaches the game: ArrowUp, Space or Enter starts a run;
//   (d) a run that starts while the picker has focus does not get the keys (ArrowRight must dash, not change the tier);
//   (e) a tap does not pick, the choice is lost on reload, a tier is under 44px high or the page scrolls sideways;
//   (f) the group or a tier has no name in the player's language, a tier other than the chosen one wears the accent,
//       or its suns do not take the tier's own text colour;
//   (g) with the kit blocked a tap or an arrow stops working;
//   (h) the kit's stylesheet takes the focus ring off the game's other buttons.
//   node tests/kit-controls.test.mjs [--live]
import { startSuite } from "./harness.mjs";

const { check: say, openPage, stop, report } = await startSuite();
const check = (name, ok, got) => say(name, ok, ok ? "" : JSON.stringify(got));
const KIT = /\/lib\/dawn-components\/v2\//, NOISE = /posthog|cloudflareinsights/;
const TIERS = ["normal", "hard", "inferno"];
const TIER = (t) => `.diffseg [data-diff="${t}"]`;

async function open({ block = NOISE, ...opts } = {}) {
  const o = await openPage({ block, viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, ...opts });
  o.page.setDefaultTimeout(8000);
  await ready(o.page);
  return o;
}
const ready = (page) => page.waitForFunction(() => typeof setDifficulty === "function" && window.DawnGlyph && document.querySelector(".diffseg svg"));
const look = (page) => page.evaluate(() => ({
  on: DIFF, saved: localStorage.getItem("zhuri_difficulty"), speed: CFG.baseSpeed === (DIFFS[DIFF].baseSpeed ?? CFG_BASE.baseSpeed), state,
  focus: document.activeElement.closest("[data-diff]")?.dataset.diff || null,
  checked: [...document.querySelectorAll(".diffseg input:checked, .diffseg [aria-checked=true]")].map((e) => e.closest("[data-diff]").dataset.diff).join(),
}));
const picked = (s, t) => s.on === t && s.checked === t && s.saved === t && s.speed && s.state === "ready";
const focusTier = (page, t) => page.evaluate((q) => { const e = document.querySelector(q); (e.querySelector("input") || e).focus(); }, TIER(t));
/** Tiers that Tab lands on, from the top of the page to the start button. */
async function stops(page) {
  const seen = [];
  await page.evaluate(() => { const b = document.body; b.tabIndex = -1; b.focus(); b.removeAttribute("tabindex"); });
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => document.activeElement.id === "btnStart" ? "end" : document.activeElement.closest("[data-diff]")?.dataset.diff || "");
    if (at === "end") return seen.join();
    if (at) seen.push(at);
  }
  return seen.join() + " (start button never reached)";
}
const ring = (page) => page.evaluate(() => { const a = document.activeElement, c = getComputedStyle(a.closest("[data-diff]") || a); return { at: a.id, style: c.outlineStyle, width: parseFloat(c.outlineWidth) }; });
const ringed = (r) => r.style !== "none" && r.width >= 1;
async function tapAll(page, at) {
  for (const t of ["inferno", "hard", "normal"]) { await page.tap(TIER(t)); const s = await look(page); check(`${at}: a tap picks ${t}`, picked(s, t), s); }
}
async function arrows(page, at) {
  await focusTier(page, "normal");
  for (const [key, want] of [["ArrowRight", "hard"], ["ArrowRight", "inferno"], ["ArrowRight", "normal"], ["ArrowLeft", "inferno"], ["ArrowUp", "hard"], ["ArrowDown", "inferno"], ["ArrowLeft", "hard"]]) {
    await page.keyboard.press(key); const s = await look(page);
    check(`${at}: ${key} picks ${want}, starts no run`, picked(s, want) && s.focus === want, s);
  }
}

for (const [name, theme, accent] of [["dark", "dark"], ["light", "light"], ["changed accent", "dark", "rgb(138, 43, 226)"]]) {
  console.log(`\n[${name}]`);
  const { ctx, page, errors } = await open({ init: `localStorage.getItem("dawn-theme") || localStorage.setItem("dawn-theme", "${theme}")` });
  await page.waitForFunction((t) => (document.documentElement.dataset.theme || "dark") === t, theme);
  if (accent) await page.evaluate((c) => document.documentElement.style.setProperty("--bronze", c), accent);
  await page.waitForTimeout(1400);   // the plaque slides in

  const first = await stops(page); check(`(a) ${name}: one Tab stop, the chosen tier`, first === "normal", first);
  const other = await ring(page); check(`(h) ${name}: the start button keeps its focus ring`, other.at === "btnStart" && ringed(other), other);

  await arrows(page, `(b) ${name}`);
  const r = await ring(page); check(`(b) ${name}: the focused tier shows a ring`, ringed(r) && r.width >= 2, r);
  const again = await stops(page); check(`(a) ${name}: the Tab stop follows the choice`, again === "hard", again);

  await focusTier(page, "hard");
  for (const key of ["Space", "Enter"]) { await page.keyboard.press(key); const s = await look(page); check(`(c) ${name}: ${key} on a tier starts no run`, picked(s, "hard"), s); }

  const g = await page.evaluate(() => {
    const bar = document.querySelector(".diffseg"), all = [...bar.querySelectorAll("[data-diff]")], probe = document.createElement("i");
    probe.style.color = "var(--bronze)"; bar.append(probe); const bronze = getComputedStyle(probe).color; probe.remove();
    return { h: all.map((e) => e.getBoundingClientRect().height), wide: document.documentElement.scrollWidth, bg: all.map((e) => getComputedStyle(e).backgroundColor), ink: all.map((e) => getComputedStyle(e.querySelector("svg")).color === getComputedStyle(e).color), bronze };
  });
  check(`(e) ${name}: three tiers, 44px high, no sideways scroll`, g.h.length === 3 && g.h.every((h) => h >= 44) && g.wide <= 320, g);
  check(`(f) ${name}: only the chosen tier wears the accent`, g.bg[1] === g.bronze && g.bg[0] !== g.bronze && g.bg[2] !== g.bronze && (!accent || g.bronze === accent) && g.ink.every(Boolean), g);

  await tapAll(page, `(e) ${name}`);
  await page.tap(TIER("inferno")); await page.reload({ waitUntil: "load" }); await ready(page);
  const kept = await look(page); check(`(e) ${name}: the choice is kept after a reload`, picked(kept, "inferno"), kept);

  // Safari does not focus a tapped button, so the picker can still hold the focus when the run begins
  await focusTier(page, "inferno");
  const run = await page.evaluate(() => { let n = 0; const real = dash; window.dash = function () { n++; return real(); }; startRun(); window.__dashes = () => n; return state; });
  await page.keyboard.press("ArrowRight");
  const d = { run, dashes: await page.evaluate(() => __dashes()), ...(await look(page)) };
  check(`(d) ${name}: ArrowRight at the start of a run dashes, the tier stays`, d.run === "run" && d.dashes === 1 && d.on === "inferno" && d.checked === "inferno", d);
  check(`${name}: no page errors`, errors.length === 0, errors);
  await ctx.close();
}

console.log("\n[names]");
for (const [lang, group] of [["zh", "難度"], ["en", "Difficulty"], ["ja", "難易度"], ["ko", "난이도"]]) {
  const { ctx, page } = await open({ init: `localStorage.setItem("zhuri_lang", "${lang}")` });
  const want = await page.evaluate((l) => ["diffNormal", "diffHard", "diffInferno"].map((k) => T[l][k]), lang);
  const got = { group: await page.getByRole("radiogroup", { name: group, exact: true }).count(), tiers: [] };
  for (const w of want) got.tiers.push(await page.getByRole("radio", { name: w, exact: true }).count());
  check(`(f) ${lang}: the group is named ${group}, each tier has its name`, got.group === 1 && got.tiers.join() === "1,1,1", { ...got, want });
  await ctx.close();
}

console.log("\n[no kit]");
{
  const asked = [];
  const { ctx, page } = await open({ init: () => {}, block: KIT });
  page.on("request", (r) => { if (KIT.test(r.url())) asked.push(r.url()); });
  await page.reload({ waitUntil: "load" }); await ready(page); await page.waitForTimeout(1400);
  check("(g) the page asks for the kit by URL", asked.length > 0, asked);
  await tapAll(page, "(g) no kit"); await arrows(page, "(g) no kit");
  await ctx.close();
}
await stop();
report();
