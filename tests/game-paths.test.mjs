// Sun Chaser coverage burn 2026-12-14: paths still untested after game-core + game-edges.
//   bird   the dive path: bounded drift, never touches the ground, a low bird hits a standing
//          runner, a high bird cannot, dash smashes a bird, a bird passing just over a
//          standing runner grazes (+1 stamina)
//   audio  every SFX builds Web Audio nodes when sound is ON, none when OFF; the ♪ toggle
//          flips label and gate; no Web Audio at all (old WebView) = silent, never a page error
//   meta   manifest parses and its icons exist at their declared sizes; og.png matches its
//          og:image:width/height; share URLs are absolute; index.html wires manifest + icons
//
// Same harness as game-core / game-edges: top-level vars/functions are window globals, the sim
// runs synchronously inside page.evaluate. Known bugs are asserted as the CORRECT behaviour,
// listed in KNOWN_BUGS, print "BUG" and do not fail the exit code.
//
//   node tests/game-paths.test.mjs                       serves this repo checkout
//   SUNCHASER_ROOT=/path/to/site node tests/game-paths.test.mjs
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(process.env.SUNCHASER_ROOT || join(dirname(fileURLToPath(import.meta.url)), ".."));
const SHARED_URL = "https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js";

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

// A fake AudioContext that counts the nodes the game builds (no real sound in CI).
const FAKE_AUDIO = () => {
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = (extra) => Object.assign({ connect() {}, disconnect() {}, start() {}, stop() {} }, extra);
  window.__audioNodes = 0; window.__audioCtxs = 0;
  class FakeAC {
    constructor() { window.__audioCtxs++; this.currentTime = 0; this.sampleRate = 8000; this.state = "running"; this.destination = node(); }
    resume() { return Promise.resolve(); }
    createOscillator() { window.__audioNodes++; return node({ type: "", frequency: param() }); }
    createGain() { window.__audioNodes++; return node({ gain: param() }); }
    createBiquadFilter() { window.__audioNodes++; return node({ type: "", frequency: param() }); }
    createBufferSource() { window.__audioNodes++; return node({ buffer: null }); }
    createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n) }; }
  }
  window.AudioContext = FakeAC; window.webkitAudioContext = FakeAC;
};
const NO_AUDIO = () => { delete window.AudioContext; delete window.webkitAudioContext; window.AudioContext = undefined; window.webkitAudioContext = undefined; };

async function open(initScript = null) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  if (initScript) await ctx.addInitScript(initScript);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route(SHARED_URL, (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto(base, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => typeof update === "function" && typeof state === "string");
  await page.evaluate(() => {
    window.__cleanRun = () => { startRun(); OBS = []; SHARDS = []; spawnT = 1e9; P.invuln = 0; P.crashT = 0; P.dashT = 0; P.dashCd = 0; P.y = 0; P.vy = 0; P.jumps = 0; P.stam = CFG.stamMax; readyT = 0; };
    window.__bird = (y, ph, x) => ({ kind: "bird", x, y, w: 52, h: 34, hit: false, grazed: false, warned: 0, ph });
  });
  return { ctx, page, errors };
}

async function birdSuite() {
  console.log("\n[bird]");
  const { ctx, page, errors } = await open();

  // drift: lowest and highest spawn rows, 8 phases each, 10 s, bird pinned far right
  let s = await page.evaluate(() => {
    const out = [];
    for (const row of [86, 116]) for (let k = 0; k < 8; k++) {
      __cleanRun(); update(0.0001);
      const y0 = groundY - row, b = __bird(y0, k * Math.PI / 4, W + 40); OBS.push(b);
      let lo = y0, hi = y0;
      for (let f = 0; f < 600; f++) { b.x = W + 40; P.stam = CFG.stamMax; update(1 / 60); lo = Math.min(lo, b.y); hi = Math.max(hi, b.y); }
      out.push({ row, k, up: y0 - lo, down: hi - y0, bottomGap: groundY - (hi + b.h), state });
    }
    return out;
  });
  const amp = 2 * 34 / 2.6 + 0.5; // peak-to-peak of ∫ sin(2.6t)·34 dt, plus frame slack
  check("bird: dive drift stays within its swing (±26 px) at every phase", s.every((r) => r.up <= amp && r.down <= amp), JSON.stringify(s.filter((r) => r.up > amp || r.down > amp)));
  check("bird: a diving bird never touches the ground", s.every((r) => r.bottomGap > 0), JSON.stringify(s.map((r) => r.bottomGap)));
  check("bird: the run survives 10 s of dive sim", s.every((r) => r.state === "run"), JSON.stringify(s.map((r) => r.state)));

  // a low bird diving onto a standing runner: crash, stamina cost, tumble
  s = await page.evaluate(() => {
    __cleanRun(); update(0.0001);
    const b = __bird(groundY - 86, 0, P.x); OBS.push(b);
    const t0 = TUMBLE.length; let hitAt = -1, stam = 0;
    for (let f = 0; f < 300 && hitAt < 0; f++) { b.x = P.x; P.y = 0; P.vy = 0; const before = P.stam; update(1 / 60); if (b.hit) { hitAt = f; stam = before - P.stam; } }
    return { hitAt, stam, crashStam: CFG.crashStam, crashT: P.crashT, tumble: TUMBLE.length - t0 };
  });
  check("bird: a low diving bird hits a standing runner", s.hitAt >= 0, JSON.stringify(s));
  check("bird: the hit costs crashStam and leaves a tumbling bird", s.hitAt >= 0 && Math.abs(s.stam - s.crashStam) < 1 && s.crashT > 0 && s.tumble === 1, JSON.stringify(s));

  // a high bird over a standing runner never connects (jump-only threat)
  s = await page.evaluate(() => {
    const res = [];
    for (let k = 0; k < 8; k++) {
      __cleanRun(); update(0.0001);
      const b = __bird(groundY - 116, k * Math.PI / 4, P.x); OBS.push(b);
      for (let f = 0; f < 300; f++) { b.x = P.x; P.y = 0; P.vy = 0; P.stam = CFG.stamMax; update(1 / 60); }
      res.push(b.hit);
    }
    return res;
  });
  check("bird: a high bird never hits a standing runner", s.every((h) => !h), JSON.stringify(s));

  // dash through a bird: smashed, a shard, no crash
  s = await page.evaluate(() => {
    __cleanRun(); update(0.0001);
    P.y = -70; P.dashT = 0.2; P.stam = 60;
    const b = __bird(groundY - 100, 0, P.x); OBS.push(b);
    const g0 = shardsGot, t0 = TUMBLE.length;
    update(1 / 120);
    return { gone: !OBS.includes(b), shards: shardsGot - g0, tumble: TUMBLE.length - t0, crashT: P.crashT, stam: P.stam };
  });
  check("bird: dashing through a bird smashes it for a shard, no crash", s.gone && s.shards === 1 && s.tumble === 1 && s.crashT === 0 && s.stam > 59, JSON.stringify(s));

  // a bird passing just over a standing runner: graze +1 stamina
  s = await page.evaluate(() => {
    __cleanRun(); update(0.0001);
    P.stam = 50;
    const py = groundY - 58;
    const b = __bird(py - 34 - 4, 0, P.x + 30); OBS.push(b); // hitbox bottom ~4 px above the head
    let delta = null;
    for (let f = 0; f < 120 && delta === null; f++) {
      P.y = 0; P.vy = 0; const before = P.stam; update(1 / 120);
      if (b.grazed) delta = P.stam - before + CFG.stamDrain / 120;
    }
    return { delta, hit: b.hit };
  });
  check("bird: a bird skimming over a standing runner grazes (+1 stamina)", !s.hit && s.delta !== null && Math.abs(s.delta - 1) < 0.05, JSON.stringify(s));

  check("bird: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function audioSuite() {
  console.log("\n[audio]");
  let { ctx, page, errors } = await open(FAKE_AUDIO);
  const ALL_SFX = () => { for (const k of Object.keys(SFX)) SFX[k](3); };
  const fire = (p) => p.evaluate((src) => { const n0 = window.__audioNodes; (0, eval)("(" + src + ")")(); return { nodes: window.__audioNodes - n0, ctxs: window.__audioCtxs, label: document.getElementById("btnSound").getAttribute("aria-pressed") + "/" + document.querySelector("#btnSound svg").dataset.glyph }; }, ALL_SFX.toString());

  let s = await page.evaluate(() => ({ ctxs: window.__audioCtxs, label: document.getElementById("btnSound").getAttribute("aria-pressed") + "/" + document.querySelector("#btnSound svg").dataset.glyph }));
  check("audio: no AudioContext before the player does anything", s.ctxs === 0, JSON.stringify(s));
  s = await fire(page);
  check("audio: sound ON — every SFX builds Web Audio nodes", s.nodes > 0 && s.label === "true/sound-on", JSON.stringify(s));
  check("audio: one AudioContext is reused, not one per sound", s.ctxs === 1, JSON.stringify(s));

  // the start overlay covers the HUD; the ♪ button is reachable once a run is on
  await page.evaluate(() => __cleanRun());
  await page.click("#btnSound");
  s = await fire(page);
  check("audio: ♪ toggle OFF relabels and silences every SFX (0 nodes)", s.nodes === 0 && s.label === "false/sound-off", JSON.stringify(s));
  await page.click("#btnSound");
  s = await fire(page);
  check("audio: ♪ toggle back ON relabels and sounds again", s.nodes > 0 && s.label === "true/sound-on", JSON.stringify(s));

  s = await page.evaluate(() => { __cleanRun(); const n0 = window.__audioNodes; P.stam = 40; SFX.jump(); return window.__audioNodes - n0; });
  check("audio: a run start does not break SFX", s > 0, String(s));
  check("audio: no page errors (fake Web Audio)", errors.length === 0, errors.join(" | "));
  await ctx.close();

  ({ ctx, page, errors } = await open(NO_AUDIO));
  s = await page.evaluate(() => {
    const hasAC = !!(window.AudioContext || window.webkitAudioContext);
    for (const k of Object.keys(SFX)) SFX[k](2);
    __cleanRun(); update(0.0001);
    // crash into a rock, graze, then die of thirst: every SFX path fires without Web Audio
    OBS.push({ kind: "rock", x: P.x, y: groundY - 38, w: 60, h: 38, hit: false, grazed: false, warned: 0, ph: 0 });
    for (let f = 0; f < 60; f++) update(1 / 60);
    P.stam = 0.01; P.invuln = 0;
    OBS.push({ kind: "rock", x: P.x, y: groundY - 38, w: 60, h: 38, hit: false, grazed: false, warned: 0, ph: 0 });
    for (let f = 0; f < 60 && state === "run"; f++) update(1 / 60);
    return { hasAC, state };
  });
  check("audio: without Web Audio the game plays silently to game over", !s.hasAC && s.state === "over", JSON.stringify(s));
  await page.evaluate(() => __cleanRun());
  await page.click("#btnSound"); await page.click("#btnSound");
  check("audio: no page errors without Web Audio (SFX + ♪ toggle)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

function pngSize(file) {
  const b = readFileSync(file);
  if (b.readUInt32BE(0) !== 0x89504e47 || b.toString("ascii", 12, 16) !== "IHDR") return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

async function metaSuite() {
  console.log("\n[meta]");
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  const meta = (attr, key) => (html.match(new RegExp(`<meta\\s+${attr}="${key.replace(/[:]/g, "\\:")}"\\s+content="([^"]*)"`)) || [])[1];

  let man = null;
  try { man = JSON.parse(readFileSync(join(ROOT, "manifest.webmanifest"), "utf8")); } catch (e) { /* asserted below */ }
  check("meta: manifest.webmanifest is valid JSON with name + start_url + icons", !!(man && man.name && man.start_url && Array.isArray(man.icons) && man.icons.length), String(man && Object.keys(man)));
  const bad = [];
  for (const ic of (man && man.icons) || []) {
    const f = join(ROOT, ic.src.replace(/^\//, ""));
    const [w, h] = ic.sizes.split("x").map(Number);
    const sz = existsSync(f) ? pngSize(f) : null;
    if (!sz || sz.w !== w || sz.h !== h) bad.push(`${ic.src} declared ${ic.sizes}, is ${sz ? sz.w + "x" + sz.h : "missing / not PNG"}`);
  }
  check("meta: every manifest icon exists as a PNG at its declared size", man && bad.length === 0, bad.join("; "));
  check("meta: manifest has a maskable icon", !!(man && man.icons.some((i) => (i.purpose || "").includes("maskable"))));

  const ogW = Number(meta("property", "og:image:width")), ogH = Number(meta("property", "og:image:height"));
  const og = existsSync(join(ROOT, "og.png")) ? pngSize(join(ROOT, "og.png")) : null;
  check("meta: og.png exists at og:image:width x og:image:height", !!og && og.w === ogW && og.h === ogH, `meta ${ogW}x${ogH}, file ${og && og.w + "x" + og.h}`);
  const ogUrl = meta("property", "og:url") || "", ogImg = meta("property", "og:image") || "", twImg = meta("name", "twitter:image") || "";
  check("meta: og:image and twitter:image are absolute URLs on the og:url host",
    /^https:\/\//.test(ogImg) && ogImg === twImg && ogUrl && new URL(ogImg).host === new URL(ogUrl).host && new URL(ogImg).pathname === "/og.png", `${ogUrl} | ${ogImg} | ${twImg}`);
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  check("meta: <title>, og:title, twitter:title and manifest name agree", title && title === meta("property", "og:title") && title === meta("name", "twitter:title") && man && man.name === title,
    `${title} | ${meta("property", "og:title")} | ${meta("name", "twitter:title")} | ${man && man.name}`);

  const links = [...html.matchAll(/<link\s+[^>]*rel="([^"]+)"[^>]*href="([^"]+)"/g)].map((m) => ({ rel: m[1], href: m[2] }));
  check("meta: index.html links the web manifest", links.some((l) => l.rel === "manifest" && /manifest\.webmanifest$/.test(l.href)), JSON.stringify(links));
  check("meta: index.html links apple-touch-icon and a real favicon",
    links.some((l) => l.rel === "apple-touch-icon") && links.some((l) => l.rel === "icon" && !l.href.startsWith("data:")), JSON.stringify(links));
}

await birdSuite();
await audioSuite();
await metaSuite();
await browser.close();
server.close();
console.log(`\n${passed} passed, ${failed} failed, ${bugs} known bug(s)`);
process.exit(failed ? 1 : 0);
