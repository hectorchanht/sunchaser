// Sun Chaser edge-path tests (coverage burn 2026-12-09).
// Fills the "still untested" list left by tests/game-core.test.mjs:
//   graze      near-miss stamina bonus: airborne only, once per obstacle, capped
//   autopause  visibilitychange pauses a run (and only a run), sim freezes, no auto-resume
//   touch      document gestures (tap / swipe up = jump, swipe right = dash, long press = nothing),
//              no gestures outside a run, on-screen buttons fire their own action only
//   spawn      obstacle spacing stays >= 340 px of road at any speed
//   soak       2 simulated minutes: no page error, effect arrays stay bounded
//   quit       Quit from pause returns to the start plaque without banking the run
//
// Same harness as game-core: the game's top-level vars/functions are window globals and the
// sim is driven synchronously inside page.evaluate. Known bugs are asserted as the CORRECT
// behaviour, listed in KNOWN_BUGS, print "BUG" and do not fail the exit code.
//
//   node tests/game-edges.test.mjs                       serves this repo checkout
//   SUNCHASER_ROOT=/path/to/site node tests/game-edges.test.mjs
import { startSuite } from "./harness.mjs";

const KNOWN_BUGS = [
  "touch: Dash button pressed <350 ms after a canvas tap does not also jump",
  "touch: Jump button after an earlier canvas touch to its left does not also dash",
];
const { check, openSeeded, stop, report } = await startSuite(KNOWN_BUGS);

async function open(seed = null) {
  const o = await openSeeded(seed, { hasTouch: true });
  // helpers that live in the page
  await o.page.evaluate(() => {
    window.__cleanRun = () => { startRun(); OBS = []; SHARDS = []; spawnT = 1e9; P.invuln = 0; P.crashT = 0; P.dashT = 0; P.dashCd = 0; P.y = 0; P.vy = 0; P.jumps = 0; P.stam = CFG.stamMax; };
    window.__touch = (type, target, x, y) => {
      const t = new Touch({ identifier: 1, target, clientX: x, clientY: y });
      target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === "touchend" ? [] : [t], changedTouches: [t] }));
    };
  });
  return o;
}

async function grazeSuite() {
  console.log("\n[graze]");
  const { ctx, page, errors } = await open();
  // a rock that has just passed behind the runner (o.x + o.w < px), never overlapping
  const pass = (playerY) => page.evaluate((playerY) => {
    __cleanRun(); P.x = Math.round(W * 0.20); P.stam = 50; P.y = playerY; P.vy = 0;
    OBS.push({ kind: "rock", x: P.x - 61, y: groundY - 38, w: 60, h: 38, hit: false, grazed: false, warned: 0, ph: 0 });
    const s0 = P.stam; update(0.001);
    const r = { gain: P.stam - s0, grazed: OBS[0] && OBS[0].grazed, hit: OBS[0] && OBS[0].hit, drain: CFG.stamDrain * 0.001 };
    const s1 = P.stam; update(0.001); r.second = P.stam - s1; return r;
  }, playerY);

  let s = await pass(-30);
  check("graze: airborne close pass over an obstacle gives +1 stamina", !s.hit && s.grazed && Math.abs(s.gain - (1 - s.drain)) < 1e-6, JSON.stringify(s));
  check("graze: the bonus is paid once per obstacle", s.second < 0, JSON.stringify(s));
  s = await pass(0);
  check("graze: running past on the ground gives nothing", s.grazed && s.gain < 0, JSON.stringify(s));
  s = await pass(-220);
  check("graze: a high, far pass gives nothing", s.grazed && s.gain < 0, JSON.stringify(s));
  s = await page.evaluate(() => {
    __cleanRun(); P.x = Math.round(W * 0.20); P.stam = CFG.stamMax; P.y = -30;
    OBS.push({ kind: "rock", x: P.x - 61, y: groundY - 38, w: 60, h: 38, hit: false, grazed: false, warned: 0, ph: 0 });
    update(0.001); return { stam: P.stam, max: CFG.stamMax };
  });
  check("graze: stamina stays capped at stamMax", s.stam <= s.max, JSON.stringify(s));
  check("graze: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function autopauseSuite() {
  console.log("\n[autopause]");
  const { ctx, page, errors } = await open();
  const hide = (hidden) => page.evaluate((hidden) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

  await hide(true);
  let s = await page.evaluate(() => state);
  check("autopause: tab hidden on the start screen changes nothing", s === "ready", s);
  await hide(false);

  // set, hide and read in one call: a frame in between would move distM past 124
  s = await page.evaluate(() => {
    __cleanRun(); distM = 123.9;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
    return { state, d: distM, ov: document.getElementById("ovPause").classList.contains("hidden"), line: document.getElementById("pauseLine").textContent };
  });
  check("autopause: tab hidden mid-run pauses and shows the pause plaque", s.state === "pause" && s.ov === false, JSON.stringify(s));
  check("autopause: pause plaque prints the floored distance", s.line.includes("123"), s.line);
  await page.waitForTimeout(300);
  const d1 = await page.evaluate(() => distM);
  check("autopause: the sim is frozen while hidden", d1 === s.d, `${s.d} -> ${d1}`);
  await hide(false);
  await page.waitForTimeout(200);
  s = await page.evaluate(() => ({ state, d: distM }));
  check("autopause: coming back does not auto-resume (player resumes)", s.state === "pause" && s.d === d1, JSON.stringify(s));
  await hide(true);
  s = await page.evaluate(() => state);
  check("autopause: hiding again while paused does not toggle back to run", s === "pause", s);
  await page.evaluate(() => { delete document.hidden; });
  check("autopause: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function touchSuite() {
  console.log("\n[touch]");
  const { ctx, page, errors } = await open();
  // one gesture on the canvas, start and end in the same task (so it reads as a quick touch)
  const gesture = (dx, dy) => page.evaluate(([dx, dy]) => {
    __cleanRun();
    __touch("touchstart", cv, 150, 500); __touch("touchend", cv, 150 + dx, 500 + dy);
    return { jumps: P.jumps, dashT: P.dashT, stam: P.stam, cost: CFG.dashCost, max: CFG.stamMax };
  }, [dx, dy]);

  let s = await gesture(0, 0);
  check("touch: quick tap jumps", s.jumps === 1 && s.dashT === 0, JSON.stringify(s));
  s = await gesture(0, -80);
  check("touch: swipe up jumps", s.jumps === 1 && s.dashT === 0, JSON.stringify(s));
  s = await gesture(90, 10);
  check("touch: swipe right dashes (and does not jump)", s.dashT > 0 && s.jumps === 0 && s.stam === s.max - s.cost, JSON.stringify(s));

  await page.evaluate(() => { __cleanRun(); __touch("touchstart", cv, 150, 500); });
  await page.waitForTimeout(420);
  s = await page.evaluate(() => { __touch("touchend", cv, 152, 502); return { jumps: P.jumps, dashT: P.dashT }; });
  check("touch: a long press without movement does nothing", s.jumps === 0 && s.dashT === 0, JSON.stringify(s));

  s = await page.evaluate(() => {
    state = "ready"; reset();
    __touch("touchstart", cv, 150, 500); __touch("touchend", cv, 150, 420);
    return { state, jumps: P.jumps };
  });
  check("touch: gestures outside a run do nothing (no accidental start)", s.state === "ready" && s.jumps === 0, JSON.stringify(s));

  // on-screen buttons: each fires its own action once and nothing else. A button's touchstart
  // stops propagation, so the document gesture handler never records where it started; its
  // touchend still bubbles to that handler, which then reads the PREVIOUS canvas touch.
  const btn = async (id, canvasX, waitMs) => {
    const pos = await page.evaluate(([id, canvasX]) => {
      __cleanRun();
      const b = document.getElementById(id).getBoundingClientRect();
      const bx = b.left + b.width / 2, by = b.top + b.height / 2;
      if (canvasX === null) { tsX = bx; tsY = by; tsT = -1e9; }   // baseline: no earlier canvas touch
      else { __touch("touchstart", cv, canvasX, by); __touch("touchend", cv, canvasX, by); }
      return { bx, by };
    }, [id, canvasX]);
    if (waitMs) await page.waitForTimeout(waitMs);
    return page.evaluate(([id, bx, by]) => {
      P.y = 0; P.vy = 0; P.jumps = 0; P.dashT = 0; P.dashCd = 0; P.stam = CFG.stamMax;
      const t = document.getElementById(id);
      __touch("touchstart", t, bx, by); __touch("touchend", t, bx, by);
      return { jumps: P.jumps, dashT: P.dashT, stam: P.stam, max: CFG.stamMax, bx: Math.round(bx), by: Math.round(by) };
    }, [id, pos.bx, pos.by]);
  };

  s = await btn("btnJump", null, 0);
  check("touch: Jump button jumps once", s.jumps === 1 && s.dashT === 0, JSON.stringify(s));
  s = await btn("btnDash", null, 0);
  check("touch: Dash button dashes, nothing else", s.dashT > 0 && s.jumps === 0, JSON.stringify(s));
  s = await btn("btnDash", 200, 0);
  check("touch: Dash button pressed <350 ms after a canvas tap does not also jump", s.dashT > 0 && s.jumps === 0, JSON.stringify(s));
  s = await btn("btnJump", 10, 400);
  check("touch: Jump button after an earlier canvas touch to its left does not also dash", s.jumps === 1 && s.dashT === 0 && s.stam === s.max, JSON.stringify(s));
  check("touch: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function spawnSuite() {
  console.log("\n[spawn]");
  const { ctx, page, errors } = await open();
  const s = await page.evaluate(() => {
    const out = [];
    const realRandom = Math.random;
    try {
      for (const d of [0, 2000, 1e6]) for (const dash of [false, true]) for (const r of [0, 0.5, 0.999]) {
        __cleanRun(); distM = d; P.dashT = dash ? 0.2 : 0;
        Math.random = () => r; spawnObstacle(); Math.random = realRandom;
        const sp = speedPx(), o = OBS[0];
        out.push({ d, dash, r, sp, gapPx: spawnT * sp, inRoad: o.x >= W, ground: o.kind === "bird" || o.y + o.h === groundY });
      }
    } finally { Math.random = realRandom; }
    return out;
  });
  check("spawn: next obstacle is always >= 340 px of road away", s.every((x) => x.gapPx >= 340), JSON.stringify(s.filter((x) => x.gapPx < 340)));
  check("spawn: obstacles appear off-screen right", s.every((x) => x.inRoad));
  check("spawn: ground obstacles sit on the ground line", s.every((x) => x.ground));

  // emergent: over 90 simulated seconds the road never puts two obstacles closer than 340 px
  const e = await page.evaluate(() => {
    __cleanRun(); spawnT = 0.5; let minGap = Infinity, spawned = 0, prevX = null;
    for (let i = 0; i < 90 * 60; i++) {
      P.stam = CFG.stamMax; P.invuln = 10; floodGap = CFG.floodSafe;
      const n = OBS.length; update(1 / 60);
      if (state !== "run") return { died: state };
      if (OBS.length > n) {
        const o = OBS[OBS.length - 1]; spawned++;
        const others = OBS.slice(0, -1).map((q) => o.x - q.x);
        if (others.length) minGap = Math.min(minGap, ...others);
      }
    }
    return { minGap, spawned, distM: Math.round(distM) };
  });
  check("spawn: 90 s of play keeps every obstacle pair >= 340 px apart", !e.died && e.spawned > 20 && e.minGap >= 340, JSON.stringify(e));
  check("spawn: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function soakSuite() {
  console.log("\n[soak]");
  const { ctx, page, errors } = await open();
  const s = await page.evaluate(() => {
    __cleanRun(); spawnT = 0.5; const peak = { OBS: 0, SHARDS: 0, PARTS: 0, POPS: 0, GHOSTS: 0, WINDS: 0, TUMBLE: 0 };
    for (let i = 0; i < 120 * 60; i++) {
      P.stam = CFG.stamMax; floodGap = CFG.floodSafe; if (P.invuln <= 0) P.invuln = 0.5;
      if (i % 50 === 0) jump(); if (i % 300 === 0) dash();
      update(1 / 60);
      if (state !== "run") return { died: state, at: i };
      for (const k of Object.keys(peak)) peak[k] = Math.max(peak[k], window[k] ? window[k].length : 0);
      // keep the render path in the loop too: it runs every real frame
      if (i % 30 === 0) render(1 / 60);
    }
    return { peak, distM: Math.round(distM), suns: sunsCaught };
  });
  check("soak: 2 simulated minutes keep the run alive under invuln", !s.died, JSON.stringify(s));
  check("soak: effect arrays stay bounded (no leak)", s.peak && Object.values(s.peak).every((n) => n < 600), JSON.stringify(s.peak));
  check("soak: no page errors from update + render", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function quitSuite() {
  console.log("\n[quit]");
  const { ctx, page, errors } = await open({ zhuri_save_v1: JSON.stringify({ v: 1, best: 100, shardBalance: 5 }) });
  await page.evaluate(() => { __cleanRun(); distM = 500; shardsGot = 9; togglePause(); });
  await page.click("#btnQuit");
  const s = await page.evaluate(() => ({
    state, distM, best, bal: SAVE.shardBalance,
    start: !document.getElementById("ovStart").classList.contains("hidden"),
    pause: document.getElementById("ovPause").classList.contains("hidden"),
    stored: JSON.parse(localStorage.getItem("zhuri_save_v1")),
  }));
  check("quit: returns to the start plaque with a fresh run", s.state === "ready" && s.start && s.pause && s.distM === 0, JSON.stringify(s));
  check("quit: an abandoned run banks nothing (best, shards)", s.best === 100 && s.bal === 5 && s.stored.best === 100 && s.stored.shardBalance === 5, JSON.stringify(s));
  check("quit: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

try {
  await grazeSuite();
  await autopauseSuite();
  await touchSuite();
  await spawnSuite();
  await soakSuite();
  await quitSuite();
} finally {
  await stop();
}
report();
