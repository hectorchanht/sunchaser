// Sun Chaser coverage burn 2026-12-28: paths still untested after core / edges / flow / paths.
//   fuzz      seeded random players on every tier: no input order breaks a printed or saved number
//   frame     the real rAF loop: a long stall is clamped, hit-stop and slow motion end by themselves
//   hud       every meter prints the state it stands for, with its warning colours
//   focus     Space after a mouse click on a HUD button jumps; it never presses that button again
//   pause     nothing can be spent while paused; a purchase mid-pause leaves the run alone
//   tabs      two open tabs share one save
//   tester    the unlock survives reload and language changes
//
// Top-level vars/functions of index.html are window globals. Known bugs are asserted as the
// CORRECT behaviour, listed in KNOWN_BUGS, print "BUG" and do not fail the exit code.
//
//   node tests/game-state.test.mjs                       serves this repo checkout
//   SUNCHASER_ROOT=/path/to/site node tests/game-state.test.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(process.env.SUNCHASER_ROOT || join(dirname(fileURLToPath(import.meta.url)), ".."));

const KNOWN_BUGS = new Set([
  "tabs: a run ended in a stale tab does not lower the record another tab set",
  "tabs: a run ended in a stale tab does not take back a pack another tab granted",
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
const J = JSON.stringify;

const types = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[extname(f)] || "application/octet-stream" }); res.end(readFileSync(f));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
console.log("serving " + ROOT);

async function open({ init = null, ...ctxOpts } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...ctxOpts });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  // the shared Dawn libs have their own suites; without them the game shows its fallbacks
  await page.route("https://dawnstudio.app/**", (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => typeof update === "function" && !!document.getElementById("dawnRedeemInput"));
  await page.evaluate(() => {
    // a run nothing can end by itself while real time passes
    window.__safeRun = () => { startRun(); OBS = []; SHARDS = []; spawnT = 1e9; };
    window.__hidden = (id) => document.getElementById(id).classList.contains("hidden");
  });
  return { ctx, page, errors };
}

async function fuzzSuite() {
  console.log("\n[fuzz]");
  const { ctx, page, errors } = await open();
  for (const tier of ["normal", "hard", "inferno"]) {
    const r = await page.evaluate((tier) => {
      const realRandom = Math.random, out = { runs: 0, unfinished: 0, bad: [], causes: {}, shards: 0, far: 0 };
      state = "ready"; reset(); setDifficulty(tier);
      best = 0; bestShards = 0; shardBalance = 0; SAVE.stamItems = 5;
      const bad = (seed, what) => { if (out.bad.length < 5) out.bad.push(`seed ${seed}: ${what}`); };
      const txt = (id) => el(id).textContent;
      let maxShards = 0;
      try {
        for (let seed = 1; seed <= 25; seed++) {
          let a = seed * 7919;   // mulberry32: the same players on every machine
          Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
          startRun();
          let prev = 0, n = 0;
          for (; n < 60 * 600 && state === "run"; n++) {
            const k = Math.random();
            if (k < 0.03) jump(); else if (k < 0.045) dash(); else if (k < 0.046) useStamItem();
            else if (k < 0.048) { togglePause(); togglePause(); }
            update(1 / 60);
            if (!(P.stam >= 0 && P.stam <= CFG.stamMax)) bad(seed, "stamina " + P.stam);
            if (!(P.y <= 0) || P.jumps > 2) bad(seed, `y ${P.y} jumps ${P.jumps}`);
            if (!(floodGap >= 0 && floodGap <= CFG.floodSafe + 120)) bad(seed, "flood " + floodGap);
            if (!(distM >= prev)) bad(seed, `distance ${prev} -> ${distM}`);
            if (!(sunM > 0 && sunM <= Math.max(CFG.sunStart, CFG.sunReset))) bad(seed, "sun " + sunM);
            prev = distM;
            if (txt("hDist") !== Math.floor(distM) + " m" || txt("hShard") !== String(shardsGot) || txt("stamVal") !== String(Math.ceil(P.stam))) bad(seed, "HUD differs from state");
          }
          if (state !== "over") { out.unfinished++; continue; }
          out.runs++; out.shards += shardsGot; out.far = Math.max(out.far, Math.floor(distM)); maxShards = Math.max(maxShards, shardsGot);
          out.causes[P.stam <= 0 ? "thirst" : "flood"] = 1;
          const v = JSON.parse(localStorage.getItem(SAVE_KEY));
          if (v.best !== out.far || v.shardBalance !== out.shards || v.bestShards !== maxShards) bad(seed, "saved " + JSON.stringify(v) + " want " + JSON.stringify([out.far, out.shards, maxShards]));
        }
      } finally { Math.random = realRandom; }
      out.items = SAVE.stamItems; return out;
    }, tier);
    check(`fuzz: ${tier} — 25 random players all reach a game over`, r.runs === 25 && r.unfinished === 0, J(r));
    check(`fuzz: ${tier} — every step keeps stamina, height, flood, sun, distance and HUD valid; every save adds up`, r.bad.length === 0, J(r.bad));
    check(`fuzz: ${tier} — the players really collected shards and refills never go negative`, r.shards > 0 && r.items >= 0, J(r));
  }
  check("fuzz: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function frameSuite() {
  console.log("\n[frame]");
  const { ctx, page, errors } = await open();
  // drive frame() by hand with rAF switched off, so the clock is the test's own
  const s = await page.evaluate(() => {
    const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
    const out = {};
    __safeRun(); last = 1000; out.speed = speedMS();
    frame(61000); out.stall = distM;
    const d = distM; hitstop = 0.09; frame(61050); out.frozen = distM === d; frame(61100); out.stillFrozen = distM === d;
    frame(61150); out.released = distM > d;
    slowmo = 0.25; let a = distM; frame(61190); const slow = distM - a; slowmo = 1; a = distM; frame(61230); out.ratio = slow / (distM - a);
    state = "over"; a = distM; frame(61270); out.overFrozen = distM === a;
    window.requestAnimationFrame = raf; last = performance.now(); return out;   // the page's own queued frame carries on
  });
  check("frame: a 60 s stall advances the run by one 50 ms step at most", s.stall > 0 && s.stall <= s.speed * 0.05 * 1.01, J(s));
  check("frame: hit-stop freezes the sim, then lets go by itself", s.frozen && s.stillFrozen && s.released, J(s));
  check("frame: slow motion runs the sim at a quarter speed", Math.abs(s.ratio - 0.25) < 0.01, J(s));
  check("frame: nothing moves after a game over", s.overFrozen, J(s));
  await page.evaluate(() => { __safeRun(); sunM = 0.01; update(0.016); });
  const caught = await page.evaluate(() => ({ suns: sunsCaught, slowmo }));
  await page.waitForFunction(() => slowmo === 1, null, { timeout: 3000 }).catch(() => {});
  const after = await page.evaluate(() => slowmo);
  check("frame: catching the sun slows time and full speed comes back", caught.suns === 1 && caught.slowmo === 0.25 && after === 1, J({ caught, after }));
  check("frame: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function hudSuite() {
  console.log("\n[hud]");
  const { ctx, page, errors } = await open();
  const s = await page.evaluate(() => {
    const read = () => { updateHUD(); return {
      stam: [el("stamVal").textContent, el("stamFill").style.width, el("stamFill").classList.contains("low")],
      sun: [el("sunVal").textContent, el("sunFill").style.width],
      flood: [el("floodVal").textContent, el("floodFill").style.width, el("floodMeter").classList.contains("close")],
      kmh: el("hSpeed").textContent, wantKmh: String(Math.round(speedPx() / CFG.pxPerM * 3.6)) }; };
    const title = read();
    __safeRun(); const start = read();
    P.stam = 29.2; sunM = 1500; floodGap = 89; distM = 1000; const low = read();
    P.stam = 30; floodGap = 90; const edge = read();
    P.dashT = 0.2; const dash = read(); P.dashT = 0; floodGap = CFG.floodSafe + 120; const wide = read();
    state = "over"; const over = read();
    state = "ready"; reset(); return { title, start, low, edge, dash, wide, over };
  });
  check("hud: speed prints 0 on the title and after a fall, km/h while running", s.title.kmh === "0" && s.over.kmh === "0" && [s.start, s.low, s.dash].every((x) => x.kmh === x.wantKmh && +x.kmh > 0), J(s));
  check("hud: stamina prints rounded up, bar matches, low colour below 30 only", J(s.low.stam) === J(["30", "29.2%", true]) && J(s.edge.stam) === J(["30", "30%", false]), J([s.low.stam, s.edge.stam]));
  check("hud: the sun bar fills as the distance to the sun shrinks", J(s.start.sun) === J(["3000 m", "0%"]) && J(s.low.sun) === J(["1500 m", "50%"]), J([s.start.sun, s.low.sun]));
  check("hud: the flood gap prints metres, warns below 90 px, bar stops at 100%", s.low.flood[0] === "6 m" && s.low.flood[2] && !s.edge.flood[2] && s.wide.flood[1] === "100%", J([s.low.flood, s.edge.flood, s.wide.flood]));
  check("hud: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function focusSuite() {
  console.log("\n[focus]");
  const { ctx, page, errors } = await open();
  await page.evaluate(() => { buyStarterPack(); __safeRun(); CFG.stamDrain = 0; P.stam = 40; });
  await page.waitForFunction(() => __hidden("ovStart"));
  await page.locator("#btnUseStam").click();
  let s = await page.evaluate(() => ({ stam: P.stam, items: SAVE.stamItems, y: P.y, focus: document.activeElement.id }));
  check("focus: clicking the refill mid-run spends one, gives +50, does not jump", s.stam === 90 && s.items === 2 && s.y === 0, J(s));
  await page.keyboard.press("Space");
  s = await page.evaluate(() => ({ items: SAVE.stamItems, jumps: P.jumps, state }));
  check("focus: Space right after that click jumps and spends no second refill", s.jumps === 1 && s.items === 2 && s.state === "run", J(s));
  await page.locator("#btnPause").click();
  await page.locator("#btnResume").click();
  await page.evaluate(() => { P.y = 0; P.vy = 0; P.jumps = 0; el("btnPause").focus(); });
  await page.keyboard.press("Space");
  s = await page.evaluate(() => ({ jumps: P.jumps, state }));
  check("focus: Space with the pause button still focused jumps, does not pause", s.state === "run" && s.jumps === 1, J(s));
  check("focus: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function pauseSuite() {
  console.log("\n[pause]");
  const { ctx, page, errors } = await open();
  const s = await page.evaluate(() => {
    SAVE.stamItems = 2; __safeRun(); P.stam = 40; distM = 50; togglePause();
    const snap = () => ({ stam: P.stam, y: P.y, vy: P.vy, cd: P.dashCd, items: SAVE.stamItems, dist: distM, shards: shardsGot, diff: DIFF, state });
    const a = snap(); jump(); dash(); const refill = useStamItem(), tier = setDifficulty("inferno"); const b = snap();
    const bought = buyStarterPack(); const c = snap();
    return { a, b, c, refill, tier, bought, balance: shardBalance };
  });
  check("pause: jump, dash, refill and difficulty are all refused", J(s.a) === J(s.b) && s.refill === false && s.tier === false, J(s));
  check("pause: a pack bought mid-pause pays the wallet, not the run", s.bought && s.balance === 150 && J({ ...s.a, items: 5 }) === J(s.c), J(s));
  check("pause: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function tabsSuite() {
  console.log("\n[tabs]");
  const { ctx, page, errors } = await open();   // the stale tab: loaded before the other one plays
  const other = await ctx.newPage();
  await other.route("https://dawnstudio.app/**", (r) => r.fulfill({ status: 404, body: "" }));
  await other.goto(base, { waitUntil: "load" });
  await other.evaluate(() => { startRun(); distM = 900; shardsGot = 7; gameOver("thirst"); buyStarterPack(); });
  const saved = () => page.evaluate(() => { const v = JSON.parse(localStorage.getItem(SAVE_KEY)); return { best: v.best, legacy: localStorage.getItem(BEST_KEY), bal: v.shardBalance, pack: v.starterPackOwned, items: v.stamItems, skins: v.skinsOwned }; });
  let s = await saved();
  check("tabs: the other tab's record and pack are saved", s.best === 900 && s.bal === 157 && s.pack, J(s));
  await page.evaluate(() => { __safeRun(); distM = 100; gameOver("thirst"); });
  s = await saved();
  check("tabs: a run ended in a stale tab does not lower the record another tab set", s.best === 900 && s.legacy === "900", J(s));
  check("tabs: a run ended in a stale tab does not take back a pack another tab granted", s.pack && s.items === 3 && s.skins.length === 1, J(s));
  check("tabs: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function testerSuite() {
  console.log("\n[tester]");
  const { ctx, page, errors } = await open();
  const label = () => page.evaluate(() => ({ price: el("btnBuyStarter").textContent, aria: el("btnBuyStarter").getAttribute("aria-label"), on: dawnTesterUnlocked() }));
  const plain = await label();
  await page.evaluate(() => { el("dawnRedeemInput").value = "DAWN222"; el("dawnRedeemBtn").click(); });
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => !!document.getElementById("dawnRedeemClear"));
  let s = await label();
  check("tester: the unlock and the $0 price survive a reload", s.on && s.price === "$0", J(s));
  await page.evaluate(() => setLang("en"));
  await page.waitForFunction(() => el("dawnRedeemClear") && el("dawnRedeemClear").textContent === "Clear tester unlock", null, { timeout: 4000 }).catch(() => {});
  s = { ...(await label()), clear: await page.evaluate(() => el("dawnRedeemClear").textContent) };
  check("tester: a language change relabels the redeem box and keeps the $0 price", s.clear === "Clear tester unlock" && s.price === "$0" && s.aria === "Test purchase", J(s));
  await page.evaluate(() => { setLang("zh"); el("dawnRedeemClear").click(); });
  s = await label();
  check("tester: clearing brings back the real price and its name", !s.on && J(s) === J(plain), J([plain, s]));
  check("tester: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

try {
  await fuzzSuite();
  await frameSuite();
  await hudSuite();
  await focusSuite();
  await pauseSuite();
  await tabsSuite();
  await testerSuite();
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${passed} passed, ${failed} failed, ${bugs} known bug(s)`);
process.exit(failed ? 1 : 0);
