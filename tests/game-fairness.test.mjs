// Sun Chaser coverage burn 2026-12-28: is the run fair, and does the screen tell the truth about it.
//   hitbox  the dashed box drawn round an obstacle is exactly the box that hurts
//   clear   every obstacle can be avoided with one jump (or by staying down), on every tier, slowest and fastest
//   warn    the "！" shows while a new obstacle enters the screen, then goes
//   flood   the drawn wall and the FLOOD meter both close in as the gap shrinks
//   magnet  a near shard is pulled in, a far one is left alone
//   loop    a long frame, a hit-stop and the sun slow-motion never skip or freeze the run
//   panel   P / Escape closes an open tab plaque before it touches the pause
//   redeem  the redeem box follows the language and announces the unlock
//
// Top-level vars/functions of index.html are window globals. Known bugs are asserted as the
// CORRECT behaviour, listed in KNOWN_BUGS, print "BUG" and do not fail the exit code.
//
//   node tests/game-fairness.test.mjs                       serves this repo checkout
//   SUNCHASER_ROOT=/path/to/site node tests/game-fairness.test.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(process.env.SUNCHASER_ROOT || join(dirname(fileURLToPath(import.meta.url)), ".."));

const KNOWN_BUGS = new Set([]);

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

// stop the page's own loop, so only the test advances time
async function halt(page) {
  // the frame already queued still runs once and asks for the next: wait for that, or it lands mid-test with an old clock
  await page.evaluate(() => { window.requestAnimationFrame = () => { window.__halted = true; return 0; }; });
  await page.waitForFunction(() => window.__halted, null, { polling: 20 });
  await page.evaluate(() => {
    const safe = window.__safeRun; window.__safeRun = () => { safe(); update(1e-6); };   // the first update places the runner
    window.__obs = (kind, x, y) => ({ kind, x, y, w: kind === "bird" ? 52 : 60, h: kind === "bird" ? 34 : kind === "thorn" ? 42 : 38, hit: false, grazed: false, warned: 0, ph: 0 });
    window.__spy = (name, fn) => { const real = ctx[name], got = []; ctx[name] = function (...a) { got.push({ a, fill: ctx.fillStyle }); return real.apply(ctx, a); }; try { fn(); } finally { delete ctx[name]; } return got; };
  });
}

async function hitboxSuite() {
  console.log("\n[hitbox]");
  const { ctx, page, errors } = await open();
  await halt(page);
  const s = await page.evaluate(() => {
    const out = {};
    for (const kind of ["rock", "thorn", "bird"]) {
      const probe = (place) => {
        __safeRun();
        const o = __obs(kind, 200, 300); OBS = [o];
        const [bx, by, bw, bh] = __spy("strokeRect", () => render(0))[0].a;
        // runner body: 28 x 52 px, standing on the ground line
        const me = { l: P.x + 6, r: P.x + 34, t: groundY - 52, b: groundY };
        const at = place({ dx: bx - 200, dy: by - 300, bw, bh }, me);
        o.x = at.x; o.y = at.y; P.stam = 100; update(1e-6);
        return o.hit;
      };
      const mid = (b, me) => me.b - 30 - b.dy;
      out[kind] = {
        rightIn: probe((b, me) => ({ x: me.r - b.dx - 1, y: mid(b, me) })), rightOut: probe((b, me) => ({ x: me.r - b.dx + 1, y: mid(b, me) })),
        leftIn: probe((b, me) => ({ x: me.l - b.dx - b.bw + 1, y: mid(b, me) })), leftOut: probe((b, me) => ({ x: me.l - b.dx - b.bw - 1, y: mid(b, me) })),
        topIn: probe((b, me) => ({ x: me.l - b.dx, y: me.t - b.dy - b.bh + 1 })), topOut: probe((b, me) => ({ x: me.l - b.dx, y: me.t - b.dy - b.bh - 1 })),
      };
    }
    return out;
  });
  for (const [kind, r] of Object.entries(s)) {
    check(`hitbox: ${kind} hits 1 px inside its drawn box`, r.rightIn && r.leftIn && r.topIn, J(r));
    check(`hitbox: ${kind} is safe 1 px outside its drawn box`, !r.rightOut && !r.leftOut && !r.topOut, J(r));
  }
  check("hitbox: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function clearSuite() {
  console.log("\n[clear]");
  const { ctx, page, errors } = await open({ viewport: { width: 320, height: 640 } });
  await halt(page);
  const s = await page.evaluate(() => {
    const out = [], real = Math.random;
    for (const tier of DIFF_IDS) for (const pace of ["slowest", "fastest"]) for (const [kind, roll, low] of [["rock", 0, 0], ["thorn", 0.4, 0], ["bird", 0.9, 0], ["bird", 0.9, 0.999]]) {
      let ways = 0, first = null;
      for (let wait = -1; wait < 150; wait += 2) {   // -1: never jump; else jump at that 1/60 s step
        state = "ready"; setDifficulty(tier); __safeRun();
        if (pace === "fastest") distM = 1e5;
        let n = 0; const seq = [roll, low, 0.5, 0];   // spawnObstacle: kind, (bird height), spacing, phase
        if (kind !== "bird") seq.splice(1, 1);
        Math.random = () => (n < seq.length ? seq[n++] : 0.5);
        try { spawnObstacle(); } finally { Math.random = real; }
        const o = OBS[0]; spawnT = 1e9;
        for (let i = 0; i < 400 && OBS.length && !o.hit; i++) { if (i === wait) jump(); P.stam = 100; update(1 / 60); SHARDS = []; }
        if (!o.hit && !OBS.length) { ways++; if (first === null) first = wait; }
      }
      out.push({ tier, pace, kind, low, ways, first });
    }
    state = "ready"; setDifficulty("normal");
    return out;
  });
  const stuck = s.filter((r) => !r.ways);
  check("clear: every obstacle can be avoided, on 3 tiers at the slowest and fastest pace", s.length === 24 && !stuck.length, J(stuck));
  // one step of 2/60 s is the finest timing tried; two adjacent winning steps is about 66 ms
  const tight = s.filter((r) => r.ways < 3);
  check("clear: never a frame-perfect jump (3+ timings work)", !tight.length, J(tight));
  check("clear: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function warnSuite() {
  console.log("\n[warn]");
  const { ctx, page, errors } = await open();
  await halt(page);
  const s = await page.evaluate(() => DIFF_IDS.map((tier) => {
    state = "ready"; setDifficulty(tier); __safeRun(); spawnObstacle(); spawnT = 1e9;
    const o = OBS[0]; let seen = 0, late = 0;
    for (let i = 0; i < 120 && OBS.length; i++) {
      P.invuln = 9; P.stam = 100; update(1 / 60);
      const marks = __spy("fillText", () => render(0)).filter((c) => c.a[0] === "！");
      if (marks.length && marks[0].a[1] < W) seen++;
      if (marks.length && i > 60) late++;
    }
    return { tier, seen, late };
  }));
  check("warn: ！ is on screen for at least 0.25 s as an obstacle enters, on every tier", s.every((r) => r.seen >= 15), J(s));
  check("warn: ！ is gone 1 s after the spawn", s.every((r) => r.late === 0), J(s));
  check("warn: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function floodSuite() {
  console.log("\n[flood]");
  const { ctx, page, errors } = await open();
  await halt(page);
  const s = await page.evaluate(() => {
    __safeRun();
    return [CFG.floodSafe, 250, 150, 89, 20].map((gap) => {
      floodGap = gap; updateHUD();
      const wall = __spy("fillRect", () => render(0)).filter((c) => c.fill === "#2c4f6e")[0];
      return { gap, edge: wall ? wall.a[0] + wall.a[2] : null, val: el("floodVal").textContent, fill: parseFloat(el("floodFill").style.width), close: el("floodMeter").classList.contains("close"), want: Math.round(gap / CFG.pxPerM) + " m" };
    });
  });
  const falls = (k, dir) => s.every((r, i) => !i || dir * (r[k] - s[i - 1][k]) > 0);
  check("flood: the drawn wall moves toward the runner as the gap shrinks", s.every((r) => r.edge !== null) && falls("edge", 1), J(s));
  check("flood: the meter prints the gap in metres and its bar shrinks with it", s.every((r) => r.val === r.want) && s[0].fill === 100 && falls("fill", -1), J(s));
  check("flood: the meter turns to its alarm look only when the flood is near", J(s.map((r) => r.close)) === J([false, false, false, true, true]), J(s));
  check("flood: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function magnetSuite() {
  console.log("\n[magnet]");
  const { ctx, page, errors } = await open();
  await halt(page);
  const s = await page.evaluate(() => {
    // shard centre `d` px above the runner's centre
    const pull = (d) => { __safeRun(); const y = groundY - 29 - d - 9; SHARDS = [{ x: P.x + 20 - 9, y, taken: false, ph: 0 }]; const o = SHARDS[0]; update(1e-6); return { moved: Math.abs(o.y - y), got: shardsGot, left: SHARDS.length }; };
    return { near: pull(40), far: pull(50), touch: pull(20) };
  });
  check("magnet: a shard 40 px away is pulled, not yet collected", s.near.moved > 5 && s.near.got === 0 && s.near.left === 1, J(s));
  check("magnet: a shard 50 px away stays on its path", s.far.moved === 0 && s.far.got === 0, J(s));
  check("magnet: a shard 20 px away is collected once", s.touch.got === 1 && s.touch.left === 0, J(s));
  check("magnet: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function loopSuite() {
  console.log("\n[loop]");
  const { ctx, page, errors } = await open();
  await halt(page);
  const s = await page.evaluate(() => {
    const out = {}; let now = 1e7; const step = (ms) => frame(now += ms);
    __safeRun(); hitstop = 0; last = now;
    let d = distM, v = speedMS(); step(10000); out.lag = distM - d; out.cap = v * 0.0501;
    // a pause of any length costs nothing
    togglePause(); d = distM; for (let i = 0; i < 20; i++) step(5000); out.paused = distM - d; togglePause(); last = now;
    // hit-stop: frozen, then released by itself
    hitstop = 0.09; d = distM; step(16); out.frozen = distM - d; for (let i = 0; i < 10; i++) step(16); out.released = distM - d;
    out.state = state;
    sunM = 0.0001; P.stam = 50; d = sunsCaught; step(16); out.caught = sunsCaught - d; out.slow = slowmo;
    return out;
  });
  await page.waitForTimeout(400);
  s.after = await page.evaluate(() => slowmo);
  check("loop: a 10 s stall advances the run by one 50 ms step at most", s.lag > 0 && s.lag <= s.cap, J(s));
  check("loop: 100 s on the pause plaque moves nothing", s.paused === 0 && s.state === "run", J(s));
  check("loop: hit-stop freezes the run, then lets go", s.frozen === 0 && s.released > 0, J(s));
  check("loop: catching the sun slows time, then full speed comes back", s.caught === 1 && s.slow < 1 && s.after === 1, J(s));
  check("loop: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function panelSuite() {
  console.log("\n[panel]");
  const { ctx, page, errors } = await open();
  await page.evaluate(() => { __safeRun(); onTab("info"); });
  const st = () => page.evaluate(() => ({ state, PANEL, panel: !__hidden("ovPanel"), pause: !__hidden("ovPause") }));
  const opened = await st();
  check("panel: opening a tab mid-run pauses the run", opened.state === "pause" && opened.panel, J(opened));
  await page.keyboard.press("Escape"); const one = await st();
  check("panel: Escape closes the tab plaque and leaves the run paused", one.state === "pause" && !one.panel && one.pause, J(one));
  await page.keyboard.press("p"); const two = await st();
  check("panel: P then resumes", two.state === "run" && !two.pause, J(two));
  await page.evaluate(() => { togglePause(); el("btnQuit").click(); onTab("records"); document.activeElement.blur(); });
  await page.keyboard.press("Space"); const three = await st();
  check("panel: Space on the title with a tab open closes it and starts the run", three.state === "run" && !three.panel, J(three));
  // a record set in this session is what the Records tab prints
  const rec = await page.evaluate(() => { distM = 432.1; shardsGot = 7; gameOver("thirst"); onTab("records"); return ["rBest", "rShards", "rBal"].map((i) => el(i).textContent); });
  check("panel: Records prints the run that just ended", J(rec) === J(["432 m", "7", "7"]), J(rec));
  check("panel: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function redeemSuite() {
  console.log("\n[redeem]");
  const { ctx, page, errors } = await open();
  await page.evaluate(() => { window.__ev = []; document.addEventListener("dawn-tester-change", (e) => __ev.push(e.detail.unlocked)); });
  const seen = {};
  for (const l of ["en", "ja", "ko", "zh"]) {
    await page.evaluate((x) => setLang(x), l);
    await page.waitForTimeout(950);   // the box polls the language every 800 ms
    seen[l] = await page.evaluate(() => document.querySelector("#dawnRedeem .dr-label").textContent);
  }
  check("redeem: the box is relabelled in each of the 4 languages", new Set(Object.values(seen)).size === 4 && seen.en === "Redeem code", J(seen));
  const s = await page.evaluate(() => {
    const out = {};
    el("dawnRedeemInput").value = "dawn222"; el("dawnRedeemBtn").click(); out.on = dawnTesterUnlocked();
    el("dawnRedeemClear").click(); out.off = dawnTesterUnlocked(); out.ev = __ev; return out;
  });
  check("redeem: unlock and clear each announce the new state once", s.on === true && s.off === false && J(s.ev) === J([true, false]), J(s));
  await page.evaluate(() => { setLang("en"); }); await page.waitForTimeout(950);
  const kept = await page.evaluate(async () => { el("dawnRedeemInput").value = "DAWN"; await new Promise((r) => setTimeout(r, 1700)); return el("dawnRedeemInput").value; });
  check("redeem: a half-typed code is not wiped by the language poll", kept === "DAWN", J(kept));
  check("redeem: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

try {
  await hitboxSuite();
  await clearSuite();
  await warnSuite();
  await floodSuite();
  await magnetSuite();
  await loopSuite();
  await panelSuite();
  await redeemSuite();
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${passed} passed, ${failed} failed, ${bugs} known bug(s)`);
process.exit(failed ? 1 : 0);
