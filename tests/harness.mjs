// Shared setup for the game-*.test.mjs suites: serve the site, launch Chromium, count checks.
// Import it in a new suite; do not paste it (conv-582). SUNCHASER_ROOT serves another copy of the site;
// --live opens https://sunchaser.dawnstudio.app/ instead.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(process.env.SUNCHASER_ROOT || join(dirname(fileURLToPath(import.meta.url)), ".."));
const FOCUS_LOCK_URL = "https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js";

// Stop the page's own loop, so only the test advances time. Needs a page from openMounted; adds __obs() and __spy().
export async function halt(page) {
  // the frame already queued still runs once and asks for the next: wait for that, or it lands mid-test with an old clock
  await page.evaluate(() => { window.requestAnimationFrame = () => { window.__halted = true; return 0; }; });
  await page.waitForFunction(() => window.__halted, null, { polling: 20 });
  await page.evaluate(() => {
    const safe = window.__safeRun; window.__safeRun = () => { safe(); update(1e-6); };   // the first update places the runner
    window.__obs = (kind, x, y) => ({ kind, x, y, w: kind === "bird" ? 52 : 60, h: kind === "bird" ? 34 : kind === "thorn" ? 42 : 38, hit: false, grazed: false, warned: 0, ph: 0 });
    window.__spy = (name, fn) => { const real = ctx[name], got = []; ctx[name] = function (...a) { got.push({ a, fill: ctx.fillStyle }); return real.apply(ctx, a); }; try { fn(); } finally { delete ctx[name]; } return got; };
  });
}

// Known bugs are asserted as the CORRECT behaviour: a listed name prints BUG and does not fail the run.
export async function startSuite(knownBugs = []) {
  const KNOWN_BUGS = new Set(knownBugs);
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
  const live = process.argv.includes("--live");
  const base = live ? "https://sunchaser.dawnstudio.app/" : `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  console.log(live ? "opening " + base : "serving " + ROOT);

  // A phone-sized page on the game. `block`: which shared libs answer 404, all of them by default (the game shows its fallbacks).
  // `ctx`: a second tab in that context. `path`: what to open, e.g. "?lang=en".
  // `at`: an https origin the page believes it is on; every request to it is answered by this server, none leaves the machine.
  async function openPage({ init = null, block = "https://dawnstudio.app/**", ctx: shared = null, path = "", at = null, lesson = false, ...ctxOpts } = {}) {
    const ctx = shared || await browser.newContext({ viewport: { width: 390, height: 844 }, ...ctxOpts });
    // every suite but first-lesson plays as someone who has had the first lesson (its flood limit would bend their numbers)
    if (!lesson) await ctx.addInitScript(() => localStorage.setItem("dawn-teach:sunchaser", "all"));
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.route(block, (r) => r.fulfill({ status: 404, body: "" }));
    if (at) await page.route(at + "/**", async (r) => r.fulfill({ response: await r.fetch({ url: base + r.request().url().slice(at.length + 1) }) }));
    await page.goto((at ? at + "/" : base) + path, { waitUntil: "load" });
    return { ctx, page, errors };
  }
  // openPage with localStorage seeded exactly as `seed` (null = empty) before the game boots.
  // Only the focus lock is blocked: game-core and game-paths use the tab bar and glyphs, so they need the live libs.
  async function openSeeded(seed = null, opts = {}) {
    const o = await openPage({ block: FOCUS_LOCK_URL, ...opts });
    await o.page.evaluate((s) => { localStorage.clear(); if (s) for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed);
    await o.page.reload({ waitUntil: "load" });
    await o.page.waitForFunction(() => typeof update === "function" && typeof state === "string");
    return o;
  }
  // openPage once every script has mounted, with __safeRun() and __hidden(id) in the page
  async function openMounted(opts = {}) {
    const o = await openPage(opts);
    await o.page.waitForFunction(() => typeof update === "function" && !!document.getElementById("dawnRedeemInput"));
    await o.page.evaluate(() => {
      // a run nothing can end by itself while real time passes
      window.__safeRun = () => { startRun(); OBS = []; SHARDS = []; spawnT = 1e9; };
      window.__hidden = (id) => document.getElementById(id).classList.contains("hidden");
    });
    return o;
  }
  async function stop() { await browser.close(); server.close(); }
  function report() {
    console.log(`\n${passed} passed, ${failed} failed, ${bugs} known bug(s)`);
    process.exit(failed ? 1 : 0);
  }
  return { check, openPage, openSeeded, openMounted, stop, report };
}
