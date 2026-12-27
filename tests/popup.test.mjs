// Sun Chaser seam test — popups close on an outside press (conv-679, design-lint T41). Exit 1 if broken:
//   the pause plaque and the tab plaques (紀錄 / 玩法 / 設定) close on a press that starts AND ends on the shade, through
//   the function their own control uses; a press inside, or a drag across the edge, keeps them open. The press that
//   resumes a run never doubles as a jump. The title and the result stay open and say why in the markup.
//
//   node tests/popup.test.mjs           local static server on the repo
//   node tests/popup.test.mjs --live    https://sunchaser.dawnstudio.app/
//   SHOTS=<dir>                         also saves a 320px screenshot of each open popup
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
let failed = 0, passed = 0;
function record(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); }
}

let base, server;
if (LIVE) base = "https://sunchaser.dawnstudio.app/";
else {
  const types = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webmanifest": "application/manifest+json" };
  server = createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
    const f = join(ROOT, p);
    if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": types[extname(f)] || "application/octet-stream" }); res.end(readFileSync(f));
  }).listen(0);
  base = `http://127.0.0.1:${server.address().port}/`;
}

const browser = await chromium.launch();
// the three screens run side by side; every line names its own
await Promise.all([{ viewport: { width: 320, height: 640 }, touch: true }, { viewport: { width: 320, height: 640 } }, { viewport: { width: 1280, height: 900 } }].map(async ({ viewport, touch }) => {
  const at = `${viewport.width}px ${touch ? "touch" : "mouse"}`;
  const check = (name, ok, detail) => record(`${at} ${name}`, ok, detail);
  const ctx = await browser.newContext({ viewport, hasTouch: !!touch, isMobile: !!touch });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.SUNCHASER && SUNCHASER.chrome() && SUNCHASER.lock());

  const press = (p) => touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y);
  const drag = async (a, b) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up(); };
  const on = (id) => page.evaluate((i) => { const o = document.getElementById(i); return !o.classList.contains("hidden") && getComputedStyle(o).visibility === "visible"; }, id);
  const st = () => page.evaluate(() => ({ state, panel: SUNCHASER.panel(), tab: SUNCHASER.chrome().active(), jumps: P.jumps, locked: SUNCHASER.lock().locked() }));
  // a point on the shade (the overlay itself is what a press lands on) and a quiet point well inside the plaque
  const points = (id) => page.evaluate((i) => {
    const v = document.getElementById(i), r = v.firstElementChild.getBoundingClientRect(), hit = (x, y) => document.elementFromPoint(x, y);
    let out = null, inside = null;
    for (let y = 4; y < innerHeight && !out; y += 5) for (let x = 5; x < innerWidth && !out; x += 5) if (hit(x, y) === v) out = { x, y };
    for (let y = r.top + 16; y < r.bottom - 16 && !inside; y += 5) for (let x = r.left + 14; x < r.right - 14 && !inside; x += 5) { const e = hit(x, y); if (e && e !== v && v.contains(e) && !e.closest("button, summary, input")) inside = { x, y }; }
    return { out, inside };
  }, id);
  async function survives(id, name) {
    check(`${name}: opens`, await on(id));
    await page.waitForTimeout(500);   // the plaque slides in
    if (process.env.SHOTS && touch) await page.screenshot({ path: join(process.env.SHOTS, name.replace(/\W+/g, "-") + ".png") });
    const p = await points(id);
    check(`${name}: has a shade and a plaque to press`, !!(p.out && p.inside), JSON.stringify(p));
    if (!p.out || !p.inside) return null;
    await press(p.inside);
    check(`${name}: a press inside keeps it open`, await on(id));
    if (!touch) {
      await drag(p.inside, p.out); check(`${name}: a drag from inside to outside keeps it open`, await on(id));
      await drag(p.out, p.inside); check(`${name}: a drag from outside to inside keeps it open`, await on(id));
    }
    return p.out;
  }
  async function leaves(id, name) {
    const out = await survives(id, name);
    if (out) await press(out);
    check(`${name}: an outside press closes it`, !(await on(id)));
  }
  async function stays(id, name) {
    const out = await survives(id, name);
    if (out) await press(out);
    await page.waitForTimeout(400);
    check(`${name}: an outside press does not dismiss it`, await on(id));
    const why = await page.evaluate((i) => document.getElementById(i).getAttribute("data-must-answer") || "", id);
    check(`${name}: says why it must be answered`, why.split(/\s+/).length >= 3, why);
  }

  // --- title, then the tab plaques over it
  await stays("ovStart", "title");
  for (const key of ["records", "info", "settings"]) {
    await page.click("#dgcTab-" + key);
    await leaves("ovPanel", key);
    const s = await st(), focus = await page.evaluate(() => document.activeElement.id);
    check(`${key}: back on the title, 逐日 is the current tab, focus on the tab that opened it`, s.state === "ready" && !s.panel && s.tab === "run" && await on("ovStart") && focus === "dgcTab-" + key, JSON.stringify({ ...s, focus }));
    if (s.panel) await page.click("#dgcTab-run");
  }

  // --- pause, and a tab plaque over the pause plaque
  await page.click("#btnStart"); await page.waitForTimeout(400);
  const before = await st();
  await page.click("#btnPause");
  await leaves("ovPause", "pause");
  let s = await st();
  check("pause: the run goes on, still locked, and the press is not a jump", s.state === "run" && s.jumps === 0 && s.locked === before.locked, JSON.stringify(s));
  if (s.state === "pause") await page.click("#btnResume");
  await page.click("#dgcTab-info");
  await leaves("ovPanel", "info mid-run");
  s = await st();
  check("info mid-run: back to the pause plaque, not straight into the run", s.state === "pause" && await on("ovPause"), JSON.stringify(s));
  if (s.panel) await page.click("#dgcTab-run");
  const out = (await points("ovPause")).out;
  if (out) await press(out);
  s = await st();
  check("info mid-run: a second outside press resumes and takes the scroll lock back", s.state === "run" && s.locked === before.locked, JSON.stringify(s));

  // --- result
  await page.evaluate(() => { if (state === "pause") togglePause(); gameOver("thirst"); });
  await page.waitForFunction(() => !document.getElementById("ovOver").classList.contains("hidden") && CER.done, null, { timeout: 8000 });
  await stays("ovOver", "result");
  await page.click("#btnAgain"); await page.waitForTimeout(400);
  check("result: its button starts the next run", (await st()).state === "run" && !(await on("ovOver")));
  check("no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}));

await browser.close(); if (server) server.close();
console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
