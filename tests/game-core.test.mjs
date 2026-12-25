// Sun Chaser core-loop tests (coverage burn 2026-12-07).
// Covers the paths a player loses progress or a run on, none of which had a test:
//   save    versioned save v1: defaults, legacy-key upgrade, whitelist, type sanitising, corrupt JSON
//   shop    starter pack grants once (+150 shards, +3 refills, skin), refill item rules, skin equip
//   run     stamina drain, thirst death, flood death, sun catch, crash + invuln, dash smash,
//           dash/jump guards, shard pickup, speed cap, pause freezes the sim
//   settle  game over banks best / best shards / shard balance into both save stores; ceremony lands on the numbers
//   i18n    4-language cycle persists and the rules plaque prints CFG
//   tester  DAWN222 redeem flag on/off and the pack button relabel
//
// The game is one classic <script>, so its top-level vars/functions (state, P, CFG, update,
// gameOver, ...) are window globals: the sim is driven synchronously inside page.evaluate,
// which the rAF loop cannot interleave.
//
// Known bugs are asserted as the CORRECT behaviour but listed in KNOWN_BUGS: they print
// "BUG" and do not fail the exit code; if one starts passing the run says so (drop it from
// the list). Any other failure exits 1.
//
//   node tests/game-core.test.mjs                       serves this repo checkout
//   SUNCHASER_ROOT=/path/to/site node tests/game-core.test.mjs   serves another copy
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(process.env.SUNCHASER_ROOT || join(dirname(fileURLToPath(import.meta.url)), ".."));
const SHARED_URL = "https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js";

const KNOWN_BUGS = new Set([
  "save: corrupt v1 JSON still recovers the legacy best record",
  "save: corrupt v1 JSON does not overwrite the legacy best key",
  "settle: equal floored distance is not a NEW RECORD",
]);

let failed = 0, passed = 0, bugs = 0;
function check(name, ok, detail = "") {
  const known = KNOWN_BUGS.has(name);
  if (ok) {
    passed++;
    console.log("  ok   " + name + (known ? "  (listed in KNOWN_BUGS but passes now — remove it)" : ""));
  } else if (known) {
    bugs++; console.log("  BUG  " + name + (detail ? " — " + detail : ""));
  } else {
    failed++; console.log("  FAIL " + name + (detail ? " — " + detail : ""));
  }
}

const types = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[extname(f)] || "application/octet-stream" }); res.end(readFileSync(f));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();

// open the game with localStorage seeded exactly as `seed` (null = empty)
async function open(seed = null) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  // stay offline: the shared focus-lock lib (if the page uses it) falls back to vendor/
  await page.route(SHARED_URL, (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto(base, { waitUntil: "load" });
  await page.evaluate((s) => { localStorage.clear(); if (s) for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed);
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => typeof update === "function" && typeof state === "string");
  return { ctx, page, errors };
}

// a clean run with nothing on the road: the sim only does what the test sets up
const CLEAN_RUN = () => { startRun(); OBS = []; SHARDS = []; spawnT = 1e9; P.invuln = 0; P.crashT = 0; P.dashT = 0; P.dashCd = 0; P.y = 0; P.vy = 0; };

async function saveSuite() {
  console.log("\n[save]");
  let o = await open();
  let s = await o.page.evaluate(() => ({ ...SAVE, best, stored: JSON.parse(localStorage.getItem("zhuri_save_v1")) }));
  check("save: fresh save is all defaults", s.best === 0 && s.bestShards === 0 && s.shardBalance === 0 && s.stamItems === 0
    && s.skinsOwned.length === 0 && s.equippedSkin === "" && s.starterPackOwned === false, JSON.stringify(s));
  check("save: fresh load writes a v1 save", s.stored && s.stored.v === 1, JSON.stringify(s.stored));
  await o.ctx.close();

  o = await open({ zhuri_best_m: "1234", zhuri_best_shards: "17" });
  s = await o.page.evaluate(() => ({ best, bestShards, hud: document.getElementById("hBest").textContent, stored: JSON.parse(localStorage.getItem("zhuri_save_v1")) }));
  check("save: legacy-only keys upgrade into v1", s.best === 1234 && s.bestShards === 17 && s.stored.best === 1234 && s.stored.bestShards === 17, JSON.stringify(s));
  check("save: HUD prints the upgraded best", s.hud === "1234 m", s.hud);
  await o.ctx.close();

  o = await open({ zhuri_save_v1: JSON.stringify({ v: 1, best: 200, bestShards: 3, shardBalance: 40 }), zhuri_best_m: "900", zhuri_best_shards: "1" });
  s = await o.page.evaluate(() => ({ best, bestShards, shardBalance }));
  check("save: the higher record wins per field (legacy best, v1 shards)", s.best === 900 && s.bestShards === 3 && s.shardBalance === 40, JSON.stringify(s));
  await o.ctx.close();

  o = await open({ zhuri_save_v1: JSON.stringify({ v: 1, best: 50, shardBalance: 9, cheat: "god", stamItems: 2 }) });
  s = await o.page.evaluate(() => JSON.parse(localStorage.getItem("zhuri_save_v1")));
  check("save: non-whitelisted fields are dropped on rewrite", !("cheat" in s) && s.best === 50 && s.shardBalance === 9 && s.stamItems === 2, JSON.stringify(s));
  await o.ctx.close();

  o = await open({ zhuri_save_v1: JSON.stringify({ v: 1, best: "999", bestShards: -4, shardBalance: -5, stamItems: "3", skinsOwned: "sun-chaser", equippedSkin: 7, starterPackOwned: 1 }) });
  s = await o.page.evaluate(() => ({ ...SAVE }));
  check("save: wrong types / negatives sanitise to safe defaults", s.best === 0 && s.bestShards === 0 && s.shardBalance === 0 && s.stamItems === 0
    && Array.isArray(s.skinsOwned) && s.skinsOwned.length === 0 && s.equippedSkin === "" && s.starterPackOwned === true, JSON.stringify(s));
  check("save: sanitised load raised no page error", o.errors.length === 0, o.errors.join(" | "));
  await o.ctx.close();

  // a torn / corrupt v1 write while the legacy mirror still holds the record
  o = await open({ zhuri_save_v1: "{not json", zhuri_best_m: "500", zhuri_best_shards: "8" });
  s = await o.page.evaluate(() => ({ best, bestShards, legacy: localStorage.getItem("zhuri_best_m") }));
  check("save: corrupt v1 JSON does not crash the page", o.errors.length === 0, o.errors.join(" | "));
  check("save: corrupt v1 JSON still recovers the legacy best record", s.best === 500 && s.bestShards === 8, JSON.stringify(s));
  check("save: corrupt v1 JSON does not overwrite the legacy best key", s.legacy === "500", `zhuri_best_m is now ${s.legacy}`);
  await o.ctx.close();
}

async function shopSuite() {
  console.log("\n[shop]");
  const { ctx, page, errors } = await open({ zhuri_save_v1: JSON.stringify({ v: 1, shardBalance: 10 }) });
  let s = await page.evaluate(() => ({ eq: equipSkin(), use: useStamItem() }));
  check("shop: equip without the skin is refused", s.eq === false);
  check("shop: refill with no items is refused", s.use === false);

  await page.locator("#btnBuyStarter").click();
  s = await page.evaluate(() => ({ ...SAVE, card: getComputedStyle(document.getElementById("starterCard")).display, bal: document.getElementById("invShardBal").textContent }));
  check("shop: pack grants +150 shards, +3 refills, the skin", s.shardBalance === 160 && s.stamItems === 3 && s.skinsOwned.includes("sun-chaser") && s.starterPackOwned, JSON.stringify(s));
  check("shop: pack card hides and balance prints 160", s.card === "none" && s.bal === "160", `${s.card} ${s.bal}`);
  s = await page.evaluate(() => ({ again: buyStarterPack(), ...SAVE }));
  check("shop: second purchase is refused, no double grant", s.again === false && s.shardBalance === 160 && s.stamItems === 3 && s.skinsOwned.length === 1, JSON.stringify(s));

  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => typeof update === "function");
  s = await page.evaluate(() => ({ ...SAVE, again: buyStarterPack() }));
  check("shop: ownership persists across reload (still one grant)", s.starterPackOwned && s.again === false && s.shardBalance === 160, JSON.stringify(s));

  s = await page.evaluate(() => [equipSkin() && SAVE.equippedSkin, equipSkin() && SAVE.equippedSkin]);
  check("shop: equip toggles the skin on and off", s[0] === "sun-chaser" && s[1] === "", JSON.stringify(s));

  s = await page.evaluate((cr) => {
    const r = {}; r.outside = useStamItem();
    (0, eval)("(" + cr + ")")();
    P.stam = CFG.stamMax; r.atFull = useStamItem(); r.itemsAfterFull = SAVE.stamItems;
    P.stam = 40; r.mid = useStamItem(); r.stamMid = P.stam;
    P.stam = 80; r.capped = useStamItem(); r.stamCap = P.stam;
    P.stam = 10; r.last = useStamItem(); r.none = (P.stam = 10, useStamItem()); r.items = SAVE.stamItems;
    r.stored = JSON.parse(localStorage.getItem("zhuri_save_v1")).stamItems;
    return r;
  }, CLEAN_RUN.toString());
  check("shop: refill outside a run is refused", s.outside === false);
  check("shop: refill at full stamina is refused and not consumed", s.atFull === false && s.itemsAfterFull === 3, JSON.stringify(s));
  check("shop: refill restores +50", s.mid === true && s.stamMid === 90, JSON.stringify(s));
  check("shop: refill caps at stamMax", s.capped === true && s.stamCap === 100, JSON.stringify(s));
  check("shop: 3 refills then refused; count persisted", s.last === true && s.none === false && s.items === 0 && s.stored === 0, JSON.stringify(s));
  check("shop: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function runSuite() {
  console.log("\n[run]");
  const { ctx, page, errors } = await open();
  const cr = CLEAN_RUN.toString();
  const sim = (fn) => page.evaluate(([cr, fn]) => { (0, eval)("(" + cr + ")")(); return (0, eval)("(" + fn + ")")(); }, [cr, fn.toString()]);

  let s = await sim(() => { const d0 = distM, ms = speedMS(); update(0.5); return { stam: P.stam, drain: CFG.stamDrain, dist: distM - d0, ms, state }; });
  check("run: stamina drains stamDrain per second", Math.abs((100 - s.stam) - s.drain * 0.5) < 1e-9, JSON.stringify(s));
  check("run: distance advances at the printed speed", Math.abs(s.dist - s.ms * 0.5) < 1e-9 && s.state === "run", JSON.stringify(s));

  s = await sim(() => { P.stam = 0.001; update(0.05); return { state, stam: P.stam, hud: document.getElementById("stamVal").textContent, kicker: document.getElementById("overKicker").textContent, k: T[LANG].overThirstK }; });
  check("run: stamina at zero ends the run as thirst", s.state === "over" && s.stam === 0 && s.kicker === s.k, JSON.stringify(s));
  check("run: thirst death prints stamina 0", s.hud === "0", s.hud);

  s = await sim(() => { P.crashT = 0.5; floodGap = 6.5; update(0.01); return { state, kicker: document.getElementById("overKicker").textContent, k: T[LANG].overFloodK }; });
  check("run: flood closing the gap ends the run as flood", s.state === "over" && s.kicker === s.k, JSON.stringify(s));

  s = await sim(() => { const g0 = floodGap; P.dashT = 0.2; update(0.01); const dashGain = floodGap - g0; P.dashT = 0; P.crashT = 0; const g1 = floodGap; update(0.01); return { dashGain, cleanGain: floodGap - g1 }; });
  check("run: dashing opens the flood gap faster than running clean", s.dashGain > s.cleanGain && s.cleanGain > 0, JSON.stringify(s));

  s = await sim(() => { sunM = 0.0001; P.stam = 90; update(0.001); return { suns: sunsCaught, sunM, reset: CFG.sunReset, stam: P.stam, state }; });
  check("run: reaching the sun counts it and resets the distance", s.suns === 1 && s.sunM === s.reset && s.state === "run", JSON.stringify(s));
  check("run: catching the sun restores stamina, capped", s.stam === 100, JSON.stringify(s));

  s = await sim(() => {
    const rock = () => ({ kind: "rock", x: P.x, y: groundY - 38, w: 60, h: 38, hit: false, grazed: false, warned: 0, ph: 0 });
    P.x = Math.round(W * 0.20);
    OBS.push(rock()); update(0.001);
    const r = { stam1: P.stam, crashT: P.crashT, invuln: P.invuln, crashStam: CFG.crashStam };
    OBS.push(rock()); update(0.001); r.stam2 = P.stam; return r;
  });
  check("run: crash costs crashStam and slows", s.stam1 < 100 - s.crashStam + 0.01 && s.stam1 > 100 - s.crashStam - 0.01 && s.crashT > 0, JSON.stringify(s));
  check("run: a second hit inside invuln costs nothing", s.invuln > 0 && s.stam1 - s.stam2 < 0.01, JSON.stringify(s));

  s = await sim(() => { P.stam = CFG.crashStam - 5; P.y = 0; OBS.push({ kind: "rock", x: Math.round(W * 0.20), y: groundY - 38, w: 60, h: 38, hit: false, grazed: false, warned: 0, ph: 0 }); update(0.001); return { stam: P.stam, state }; });
  check("run: a crash that empties stamina ends the run", s.state === "over" && s.stam === 0, JSON.stringify(s));

  s = await sim(() => {
    P.x = Math.round(W * 0.20); dash(); const r = { stamAfterDash: P.stam, cost: CFG.dashCost };
    OBS.push({ kind: "thorn", x: P.x, y: groundY - 42, w: 60, h: 42, hit: false, grazed: false, warned: 0, ph: 0 });
    update(0.001); r.obs = OBS.length; r.shards = shardsGot; r.stam = P.stam; return r;
  });
  check("run: dash costs dashCost", s.stamAfterDash === 100 - s.cost, JSON.stringify(s));
  check("run: dashing through an obstacle smashes it for a shard, no crash", s.obs === 0 && s.shards === 1 && s.stam > 100 - s.cost - 0.01, JSON.stringify(s));

  s = await sim(() => {
    const r = {}; P.stam = CFG.dashCost - 1; dash(); r.lowStam = P.dashT;
    P.stam = 100; dash(); r.first = P.stam; dash(); r.cooldown = P.stam; return r;
  });
  check("run: dash refused below dashCost stamina", s.lowStam === 0, JSON.stringify(s));
  check("run: dash refused during cooldown", s.first === s.cooldown, JSON.stringify(s));

  s = await sim(() => {
    const r = {}; jump(); r.j1 = [P.jumps, P.vy === -CFG.jumpV];
    P.y = -40; jump(); r.j2 = [P.jumps, P.vy === -CFG.jump2V];
    P.vy = 5; jump(); r.j3 = [P.jumps, P.vy]; return r;
  });
  check("run: jump, double jump, no triple jump", s.j1[0] === 1 && s.j1[1] && s.j2[0] === 2 && s.j2[1] && s.j3[0] === 2 && s.j3[1] === 5, JSON.stringify(s));

  s = await sim(() => {
    P.x = Math.round(W * 0.20); P.stam = 98;
    const py = groundY + P.y - 58;
    SHARDS.push({ x: P.x + 20 - 9, y: py + 29 - 9, taken: false, ph: 0 });
    update(0.001); return { got: shardsGot, left: SHARDS.length, stam: P.stam };
  });
  check("run: touching a shard collects it and caps stamina", s.got === 1 && s.left === 0 && s.stam === 100, JSON.stringify(s));

  s = await sim(() => {
    const r = {}; distM = 1e6; r.cap = speedPx() === CFG.maxSpeed;
    P.dashT = 0.1; r.dashCap = speedPx() === CFG.maxSpeed * CFG.dashMult; P.dashT = 0;
    distM = 0; P.crashT = 0.5; r.slow = Math.abs(speedPx() - CFG.baseSpeed * CFG.crashSlowMult) < 1e-9; return r;
  });
  check("run: speed caps at maxSpeed (dash cap x dashMult) and crash slows", s.cap && s.dashCap && s.slow, JSON.stringify(s));

  // pause through the real key path: the sim must freeze, then resume
  await sim(() => true);
  await page.keyboard.press("Escape");
  const p0 = await page.evaluate(() => ({ state, d: distM, ov: document.getElementById("ovPause").classList.contains("hidden") }));
  await page.waitForTimeout(300);
  const p1 = await page.evaluate(() => distM);
  check("run: Escape pauses and shows the pause plaque", p0.state === "pause" && p0.ov === false, JSON.stringify(p0));
  check("run: paused sim does not advance", p1 === p0.d, `${p0.d} -> ${p1}`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const p2 = await page.evaluate(() => ({ state, d: distM }));
  check("run: Escape again resumes and the sim advances", p2.state === "run" && p2.d > p1, JSON.stringify(p2));
  check("run: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function settleSuite() {
  console.log("\n[settle]");
  let { ctx, page, errors } = await open({ zhuri_save_v1: JSON.stringify({ v: 1, best: 100, bestShards: 2, shardBalance: 7 }) });
  let s = await page.evaluate((cr) => {
    (0, eval)("(" + cr + ")")(); distM = 321.7; shardsGot = 5; sunsCaught = 1; gameOver("thirst");
    return { best, bestShards, shardBalance, isRec: CER.isRec, v1: JSON.parse(localStorage.getItem("zhuri_save_v1")), lb: localStorage.getItem("zhuri_best_m"), ls: localStorage.getItem("zhuri_best_shards") };
  }, CLEAN_RUN.toString());
  check("settle: new best is the floored distance, flagged as record", s.best === 321 && s.isRec === true, JSON.stringify(s));
  check("settle: shards bank into the balance and best shards", s.bestShards === 5 && s.shardBalance === 12, JSON.stringify(s));
  check("settle: both save stores written", s.v1.best === 321 && s.v1.bestShards === 5 && s.v1.shardBalance === 12 && s.lb === "321" && s.ls === "5", JSON.stringify(s));
  await page.waitForTimeout(800);
  await page.keyboard.press("Enter"); // skip the ceremony to its final printed state
  s = await page.evaluate(() => ({ state, dist: oDist.textContent, shard: oShard.textContent, suns: oSuns.textContent, best: oBest.textContent, rec: newRec.classList.contains("show"), done: CER.done }));
  check("settle: Enter skips the ceremony to the exact numbers", s.done && s.dist === "321 m" && s.shard === "5" && s.suns === "1" && s.best === "321 m", JSON.stringify(s));
  check("settle: record banner shows", s.rec === true);
  await page.keyboard.press("Enter");
  s = await page.evaluate(() => ({ state, dist: distM, shards: shardsGot, bal: shardBalance }));
  check("settle: Enter again starts a fresh run, balance kept", s.state === "run" && s.shards === 0 && s.dist < 50 && s.bal === 12, JSON.stringify(s));

  s = await page.evaluate((cr) => {
    (0, eval)("(" + cr + ")")(); distM = 50; shardsGot = 0; gameOver("flood");
    return { best, isRec: CER.isRec, bal: shardBalance };
  }, CLEAN_RUN.toString());
  check("settle: a shorter run keeps the best and is not a record", s.best === 321 && s.isRec === false && s.bal === 12, JSON.stringify(s));

  s = await page.evaluate((cr) => {
    (0, eval)("(" + cr + ")")(); distM = 321.4; gameOver("thirst");
    return { best, isRec: CER.isRec };
  }, CLEAN_RUN.toString());
  check("settle: equal floored distance is not a NEW RECORD", s.isRec === false, `best stays ${s.best} m but the run is flagged a record (distM 321.4 > best 321)`);
  check("settle: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function i18nSuite() {
  console.log("\n[i18n]");
  let { ctx, page, errors } = await open();
  const s = await page.evaluate(() => {
    const seen = [LANG]; for (let i = 0; i < 4; i++) { cycleLang(); seen.push(LANG + "/" + document.documentElement.lang + "/" + localStorage.getItem("zhuri_lang")); }
    return seen;
  });
  check("i18n: cycle zh -> en -> ja -> ko -> zh, html lang + key follow", JSON.stringify(s) === JSON.stringify(["zh", "en/en/en", "ja/ja/ja", "ko/ko/ko", "zh/zh-Hant/zh"]), JSON.stringify(s));
  await page.evaluate(() => setLang("en"));
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => typeof update === "function");
  const r = await page.evaluate(() => ({ lang: LANG, start: document.getElementById("btnStart").getAttribute("aria-label"), rules: document.getElementById("rulesBox").textContent, drain: CFG.stamDrain, crash: CFG.crashStam, sun: CFG.sunSpeed }));
  check("i18n: language persists across reload", r.lang === "en" && r.start === "RUN", JSON.stringify(r));
  check("i18n: rules plaque prints the CFG numbers", r.rules.includes("−" + r.drain) && r.rules.includes("−" + r.crash) && r.rules.includes(r.sun + " m/s"), r.rules);
  const bad = await page.evaluate(() => { setLang("xx"); return LANG; });
  check("i18n: unknown language is ignored", bad === "en", bad);
  check("i18n: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function testerSuite() {
  console.log("\n[tester]");
  const { ctx, page, errors } = await open();
  await page.click("#dgcTab-settings");   // the redeem box lives in the 設定 tab
  await page.waitForSelector("#dawnRedeemInput");
  const orig = await page.locator("#btnBuyStarter").textContent();
  await page.fill("#dawnRedeemInput", "nope");
  await page.click("#dawnRedeemBtn");
  let s = await page.evaluate(() => ({ flag: localStorage.getItem("dawn-tester-unlock"), msg: document.getElementById("dawnRedeemMsg").className }));
  check("tester: wrong code is refused", s.flag === null && s.msg.includes("bad"), JSON.stringify(s));
  await page.fill("#dawnRedeemInput", "  dawn222 ");
  await page.click("#dawnRedeemBtn");
  s = await page.evaluate(() => ({ flag: localStorage.getItem("dawn-tester-unlock"), api: window.dawnTesterUnlocked(), btn: document.getElementById("btnBuyStarter").textContent, label: document.getElementById("btnBuyStarter").getAttribute("aria-label"), tag: document.getElementById("btnBuyStarter").getAttribute("data-dawn-tester") }));
  check("tester: DAWN222 (case/space-insensitive) sets the flag", s.flag === "1" && s.api === true, JSON.stringify(s));
  check("tester: pack button relabels to Test purchase", s.btn === "$0" && s.label === "測試購買" && s.tag === "1", JSON.stringify(s));
  await page.click("#dawnRedeemClear");
  s = await page.evaluate(() => ({ flag: localStorage.getItem("dawn-tester-unlock"), btn: document.getElementById("btnBuyStarter").textContent, label: document.getElementById("btnBuyStarter").getAttribute("aria-label") }));
  check("tester: clear removes the flag and restores the label", s.flag === null && s.btn === orig && s.label === "買入禮包 US$0.99", JSON.stringify(s) + " orig=" + orig);
  check("tester: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

try {
  console.log("serving " + ROOT);
  await saveSuite();
  await shopSuite();
  await runSuite();
  await settleSuite();
  await i18nSuite();
  await testerSuite();
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${passed} passed, ${failed} failed, ${bugs} known bug(s)`);
process.exit(failed ? 1 : 0);
