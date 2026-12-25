// Sun Chaser coverage burn 2026-12-21: paths still untested after core / edges / paths / chrome.
//   ceremony  the settlement plays by itself to the exact numbers; a tap skips it without
//             restarting; a restart is never covered by the previous run's game-over plaque
//   keyboard  every documented key; typing in the redeem box; Enter on a focused button
//   quit      quitting right after a start still leaves the start plaque on screen
//   storage   blocked localStorage / unknown saved difficulty never break the game
//   resize    rotating mid-run re-lays the canvas and keeps obstacles on the ground line
//   i18n      the 4 dictionaries carry the same keys and cover every data-i in the page
//   tiers     drain / crash / shard cost what the chosen tier's rules plaque prints
//   render    the equipped skin and the hurt pose are the sprites actually drawn
//
// Top-level vars/functions of index.html are window globals. Known bugs are asserted as the
// CORRECT behaviour, listed in KNOWN_BUGS, print "BUG" and do not fail the exit code.
//
//   node tests/game-flow.test.mjs                       serves this repo checkout
//   SUNCHASER_ROOT=/path/to/site node tests/game-flow.test.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(process.env.SUNCHASER_ROOT || join(dirname(fileURLToPath(import.meta.url)), ".."));

const KNOWN_BUGS = new Set([
  "ceremony: a quick restart is not covered by the old game-over plaque",
  "keyboard: typing DAWN222 in the redeem box enters the code and starts no run",
  "keyboard: Enter in the redeem box does not also start a run",
  "keyboard: Enter on a focused difficulty button picks it, starts no run",
  "quit: quitting within 300 ms of the start still shows the start plaque",
  "resize: an obstacle already on the road stays on the ground line",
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

async function ceremonySuite() {
  console.log("\n[ceremony]");
  const { ctx, page, errors } = await open();
  const die = (dist, shards, suns) => page.evaluate(([d, s, n]) => {
    __safeRun(); distM = d; shardsGot = s; sunsCaught = n; gameOver("thirst");
  }, [dist, shards, suns]);
  const board = () => page.evaluate(() => ({
    nums: ["oDist", "oShard", "oSuns", "oBest"].map((i) => el(i).textContent), done: !!(CER && CER.done),
    pre: document.querySelectorAll("#ovOver .pill.pre").length, rec: el("newRec").classList.contains("show"),
    hint: el("skipHint").classList.contains("gone"), state, over: !__hidden("ovOver"),
  }));

  await die(777.7, 12, 2);
  await page.waitForFunction(() => !__hidden("ovOver") && !CER.done);
  let s = await board();
  check("ceremony: rows start hidden, with the skip hint and no record banner yet", s.pre > 0 && !s.rec && !s.hint, J(s));
  await page.waitForFunction(() => CER.done, null, { timeout: 8000 });
  s = await board();
  check("ceremony: with no input it lands on the exact run numbers", J(s.nums) === J(["777 m", "12", "2", "777 m"]) && s.pre === 0 && s.hint, J(s));
  check("ceremony: the record banner is the finale of a record run", s.rec, J(s));
  await page.waitForTimeout(200);
  s = await board();
  check("ceremony: no late counter tick overwrites the final numbers", J(s.nums) === J(["777 m", "12", "2", "777 m"]), J(s));

  await die(50, 3, 0);
  await page.waitForFunction(() => !__hidden("ovOver") && CER && !CER.done);
  await page.locator("#deathLine").click();
  s = await board();
  check("ceremony: a tap skips to the exact numbers and does not restart", s.done && s.state === "over" && J(s.nums) === J(["50 m", "3", "0", "777 m"]) && !s.rec, J(s));
  await page.locator("#deathLine").click();
  s = await board();
  check("ceremony: a second tap on the plaque does not restart either", s.state === "over" && s.over, J(s));

  await page.locator("#btnAgain").click();
  await page.waitForFunction(() => __hidden("ovOver"));
  s = await board();
  check("ceremony: Again starts a fresh run and clears the plaque", s.state === "run" && !s.over, J(s));

  // impatient player: Enter (skip) + Enter (again) before the plaque's 650 ms delay is over
  await die(60, 0, 0);
  await page.keyboard.press("Enter"); await page.keyboard.press("Enter");
  const mid = await page.evaluate(() => { OBS = []; SHARDS = []; spawnT = 1e9; return state; });
  await page.waitForTimeout(900);
  s = await board();
  check("ceremony: Enter Enter right after a fall is accepted as a restart", mid === "run", mid);
  check("ceremony: a quick restart is not covered by the old game-over plaque", !(s.state === "run" && s.over), J(s));
  check("ceremony: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();

  const r = await open({ reducedMotion: "reduce" });
  s = await r.page.evaluate(() => {
    __safeRun(); distM = 88.8; shardsGot = 4; gameOver("flood"); startCeremony();
    return { nums: ["oDist", "oShard", "oSuns", "oBest"].map((i) => el(i).textContent), done: CER.done, trauma };
  });
  check("ceremony: reduced motion prints the numbers at once, with no screen shake", s.done && s.trauma === 0 && J(s.nums) === J(["88 m", "4", "0", "88 m"]), J(s));
  await r.ctx.close();
}

async function keyboardSuite() {
  console.log("\n[keyboard]");
  const { ctx, page, errors } = await open();
  const press = async (key) => {
    await page.evaluate(() => { __safeRun(); });
    await page.keyboard.press(key);
    return page.evaluate(() => ({ jumps: P.jumps, dashed: P.dashCd > 0 }));
  };
  const bad = [];
  for (const k of ["Space", "ArrowUp", "KeyW"]) { const r = await press(k); if (r.jumps !== 1 || r.dashed) bad.push(k + J(r)); }
  for (const k of ["ShiftLeft", "ShiftRight", "ArrowRight", "KeyD"]) { const r = await press(k); if (r.jumps !== 0 || !r.dashed) bad.push(k + J(r)); }
  check("keyboard: Space/Up/W jump, Shift/Right/D dash, nothing else", bad.length === 0, bad.join(" "));

  await page.reload(); await page.waitForFunction(() => !!document.getElementById("dawnRedeemInput"));
  const st = [];
  for (const k of ["Space", "Enter"]) {
    await page.evaluate(() => { document.getElementById("btnQuit").click(); });
    await page.keyboard.press(k); st.push(await page.evaluate(() => state));
  }
  check("keyboard: Space and Enter start a run from the title", st.every((x) => x === "run"), J(st));

  await page.reload(); await page.waitForFunction(() => !!document.getElementById("dawnRedeemInput"));
  await page.locator("#dawnRedeemInput").click();
  await page.keyboard.type("DAWN222");
  let s = await page.evaluate(() => ({ state, val: document.getElementById("dawnRedeemInput").value }));
  check("keyboard: typing DAWN222 in the redeem box enters the code and starts no run", s.state === "ready" && s.val === "DAWN222", J(s));

  await page.reload(); await page.waitForFunction(() => !!document.getElementById("dawnRedeemInput"));
  await page.locator("#dawnRedeemInput").fill("DAWN222");
  await page.keyboard.press("Enter");
  s = await page.evaluate(() => ({ state, unlocked: dawnTesterUnlocked() }));
  check("keyboard: Enter in the redeem box redeems", s.unlocked, J(s));
  check("keyboard: Enter in the redeem box does not also start a run", s.state === "ready", J(s));

  await page.reload(); await page.waitForFunction(() => !!document.getElementById("dawnRedeem"));
  await page.locator('.diffopt[data-diff="hard"]').focus();
  await page.keyboard.press("Enter");
  s = await page.evaluate(() => ({ state, diff: DIFF }));
  check("keyboard: Enter on a focused difficulty button picks it, starts no run", s.state === "ready" && s.diff === "hard", J(s));
  check("keyboard: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function quitSuite() {
  console.log("\n[quit]");
  const { ctx, page, errors } = await open();
  // start -> Esc -> Quit inside the 300 ms the start plaque takes to leave
  await page.evaluate(() => { __safeRun(); togglePause(); el("btnQuit").click(); });
  await page.waitForTimeout(600);
  const s = await page.evaluate(() => ({ state, start: !__hidden("ovStart"), leaving: el("ovStart").classList.contains("leaving") }));
  check("quit: quitting within 300 ms of the start still shows the start plaque", s.state === "ready" && s.start && !s.leaving, J(s));
  check("quit: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function storageSuite() {
  console.log("\n[storage]");
  let { ctx, page, errors } = await open({ init: () => {
    for (const m of ["getItem", "setItem", "removeItem"]) Storage.prototype[m] = () => { throw new DOMException("blocked", "SecurityError"); };
  } });
  let s = await page.evaluate(() => {
    setLang("en"); setDifficulty("hard"); buyStarterPack();
    __safeRun(); distM = 42.5; shardsGot = 2; gameOver("thirst"); finishCeremony();
    return { state, best, shardBalance, lang: document.documentElement.lang, diff: DIFF, dist: el("oDist").textContent };
  });
  check("storage: with localStorage blocked a full session still works in memory",
    s.state === "over" && s.best === 42 && s.shardBalance === 152 && s.lang.startsWith("en") && s.diff === "hard" && s.dist === "42 m", J(s));
  check("storage: blocked localStorage raises no page error", errors.length === 0, errors.join(" | "));
  await ctx.close();

  ({ ctx, page, errors } = await open({ init: () => { localStorage.setItem("zhuri_difficulty", "nightmare"); localStorage.setItem("zhuri_lang", "xx"); } }));
  s = await page.evaluate(() => ({ diff: DIFF, same: JSON.stringify(CFG) === JSON.stringify(CFG_BASE), known: LANGS.includes(LANG), checked: [...document.querySelectorAll('.diffopt[aria-checked="true"]')].map((b) => b.dataset.diff) }));
  check("storage: unknown saved difficulty / language fall back to valid ones", s.diff === "normal" && s.same && s.known && J(s.checked) === J(["normal"]), J(s));
  check("storage: no page errors on unknown saved values", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function resizeSuite() {
  console.log("\n[resize]");
  const { ctx, page, errors } = await open();
  await page.evaluate(() => {
    __safeRun(); P.invuln = 1e9;
    OBS.push({ kind: "rock", x: 5000, y: groundY - 38, w: 60, h: 38, hit: false, grazed: false, warned: 0, ph: 0 });
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => W === 844 && H === 390);
  const s = await page.evaluate(() => {
    update(0.016); render(0.016);
    return { cw: cv.width / DPR, ch: cv.height / DPR, groundY, px: P.x, foot: OBS[0].y + OBS[0].h, state };
  });
  check("resize: rotating mid-run re-lays canvas, ground and runner", s.cw === 844 && s.ch === 390 && s.groundY === 312 && s.px === 169 && s.state === "run", J(s));
  check("resize: an obstacle already on the road stays on the ground line", s.foot === s.groundY, J(s));
  check("resize: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function i18nSuite() {
  console.log("\n[i18n]");
  const { ctx, page, errors } = await open();
  const s = await page.evaluate(() => {
    const ref = Object.keys(T.zh || T[LANGS[0]]).sort(), out = { diff: [], missing: [], fns: [] };
    for (const l of LANGS) {
      const keys = Object.keys(T[l]);
      ref.filter((k) => !keys.includes(k)).forEach((k) => out.diff.push(`${l} lacks ${k}`));
      keys.filter((k) => !ref.includes(k)).forEach((k) => out.diff.push(`${l} extra ${k}`));
      keys.filter((k) => T[l][k] === "").forEach((k) => out.diff.push(`${l} empty ${k}`));
      document.querySelectorAll("[data-i]").forEach((e) => { if (typeof T[l][e.dataset.i] !== "string") out.missing.push(`${l}:${e.dataset.i}`); });
      const p = T[l].pauseText(123, 456);
      if (!T[l].deathThirst(123).includes("123") || !T[l].deathFlood(123).includes("123") || !p.includes("123") || !p.includes("456")) out.fns.push(l);
      if (T[l].rules().length !== T[LANGS[0]].rules().length) out.fns.push(l + " rules");
    }
    return out;
  });
  check("i18n: all 4 dictionaries carry the same non-empty keys", s.diff.length === 0, s.diff.join(", "));
  check("i18n: every data-i in the page resolves in every language", s.missing.length === 0, s.missing.join(", "));
  check("i18n: death / pause lines print the run numbers; same rule rows everywhere", s.fns.length === 0, s.fns.join(", "));
  check("i18n: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function tierSuite() {
  console.log("\n[tiers]");
  const { ctx, page, errors } = await open();
  for (const tier of ["normal", "hard", "inferno"]) {
    const s = await page.evaluate((id) => {
      state = "ready"; setDifficulty(id);
      const printed = [...document.querySelectorAll("#rulesBox .rule b")].map((b) => b.textContent);
      __safeRun(); let a = P.stam; update(0.01); const drain = (a - P.stam) / 0.01;
      const clean = () => { __safeRun(); update(0.0001); };
      clean(); OBS.push({ kind: "rock", x: P.x, y: groundY - 38, w: 60, h: 38, hit: false, grazed: false, warned: 0, ph: 0 });
      a = P.stam; update(0.0001); const crash = a - P.stam, slow = P.crashT;
      clean(); P.stam = 50; SHARDS.push({ x: P.x + 11, y: groundY - 38, taken: false, ph: 0 });
      a = P.stam; update(0.0001); const shard = P.stam - a;
      state = "ready";
      return { printed, drain, crash, slow, shard, want: { ...DIFFS[id] } };
    }, tier);
    const num = (i) => Math.abs(parseFloat(s.printed[i].replace("−", "-")));
    const near = (a, b) => Math.abs(a - b) < 0.02;
    check(`tiers: ${tier} run costs what its plaque prints (drain, shard, crash)`,
      near(s.drain, num(0)) && near(s.shard, num(1)) && near(s.crash, num(3)), J(s));
    if (tier !== "normal") check(`tiers: ${tier} drain, crash and slow time are that tier's own numbers`,
      near(s.drain, s.want.stamDrain) && near(s.crash, s.want.crashStam) && near(s.slow, s.want.crashSlowTime), J(s));
  }
  check("tiers: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function renderSuite() {
  console.log("\n[render]");
  const { ctx, page, errors } = await open();
  const s = await page.evaluate(() => {
    const names = { sprRunA, sprRunB, sprAir, sprRunAG, sprRunBG, sprAirG, sprRunAH, sprRunBH, sprAirH };
    const drawn = (setup) => {
      __safeRun(); P.x = 78; P.animT = 0; setup();
      const seen = [], orig = ctx.drawImage;
      ctx.drawImage = function (img, ...r) { const n = Object.keys(names).find((k) => names[k] === img); if (n) seen.push(n); return orig.call(this, img, ...r); };
      try { render(0); } finally { delete ctx.drawImage; }
      return seen.join("+");
    };
    const out = { plain: drawn(() => {}), air: drawn(() => { P.y = -50; }) };
    buyStarterPack(); equipSkin();
    out.skin = drawn(() => {}); out.skinAir = drawn(() => { P.y = -50; });
    out.hurt = drawn(() => { P.hurtT = 0.3; });
    equipSkin(); out.off = drawn(() => {});
    return out;
  });
  check("render: the runner draws the plain ground / air poses", s.plain === "sprRunA" && s.air === "sprAir", J(s));
  check("render: the equipped skin is what gets drawn, and unequip reverts it", s.skin === "sprRunAG" && s.skinAir === "sprAirG" && s.off === "sprRunA", J(s));
  check("render: the hurt pose wins over the skin", s.hurt === "sprRunAH", J(s));
  check("render: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

try {
  await ceremonySuite();
  await keyboardSuite();
  await quitSuite();
  await storageSuite();
  await resizeSuite();
  await i18nSuite();
  await tierSuite();
  await renderSuite();
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${passed} passed, ${failed} failed, ${bugs} known bug(s)`);
process.exit(failed ? 1 : 0);
