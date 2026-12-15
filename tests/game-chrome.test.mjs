// Sun Chaser seam tests — Dawn game chrome (Dawn-Design §7, conv-482; fleet design lint T21).
// Fails if broken:
//   (i)   the game surface carries a header along the top (resources = the HUD, moved in) and footer tabs
//         along the bottom (3 tabs, one row, >=44px, exactly one current), from the ONE shared lib by URL
//   (ii)  play stays clear of the chrome: meters below the header, DASH/JUMP above the tabs, the lock above the header
//   (iii) leaving the stage mid-run pauses it (no lost run), one plaque at a time, 逐日 brings the pause plaque back
//   (iv)  tabs follow the language cycle; 紀錄 prints the saved records; 設定 sound + language work
//   (v)   if the shared chrome fails to load, the tab row says so (tap reloads) and the game still starts
//   (vi)  design lint T7/T11/T12: the how-to sits in a closed <details>; meters + DASH/JUMP are hidden on the start
//         plaque (nothing under it) and shown once the run starts; the flood meter prints a value, never a bare "—"
// plus: the shared lib is served at its URL with the pinned MD5, and the page carries no vendored copy.
//
//   node tests/game-chrome.test.mjs              local (static server on the repo)
//   node tests/game-chrome.test.mjs --live       https://sunchaser.dawnstudio.app/ (+ live MD5 == repo)
//   DAWN_GAME_CHROME_LIB=/path/dawn-game-chrome.js node tests/game-chrome.test.mjs   pre-publish: serve that file as the shared lib
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const LIVE_URL = "https://sunchaser.dawnstudio.app/";
const SHARED_URL = "https://dawnstudio.app/lib/dawn-game-chrome/v1/dawn-game-chrome.js";
const SHARED_MD5 = /* DawnGameChrome v1 as served */ "84be1da04aaf2454707588a35794af7d";
const md5 = (b) => createHash("md5").update(b).digest("hex");

let failed = 0, passed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); }
}

const LOCAL_LIB = process.env.DAWN_GAME_CHROME_LIB;
const LIB_BODY = LOCAL_LIB ? readFileSync(LOCAL_LIB) : Buffer.from(await (await fetch(SHARED_URL, { cache: "no-store" })).arrayBuffer());
if (!LOCAL_LIB) check("shared lib served at " + SHARED_URL + " + MD5 pinned", md5(LIB_BODY) === SHARED_MD5, md5(LIB_BODY));
const html = readFileSync(join(ROOT, "index.html"), "utf8");
check("page loads the shared chrome by URL, no vendored copy", html.includes(`<script src="${SHARED_URL}"></script>`) && !/vendor\/dawn-game-chrome|Dawn Game Chrome v1 — the one|var MIN_TABS/.test(html));

let base, server;
if (LIVE) {
  base = LIVE_URL;
  const live = Buffer.from(await (await fetch(LIVE_URL, { cache: "no-store" })).arrayBuffer());
  check("live index.html MD5 == repo", md5(live) === md5(readFileSync(join(ROOT, "index.html"))), md5(live));
} else {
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
async function open(mode, vp = { width: 360, height: 740 }) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  if (mode === "missing") await page.route(SHARED_URL, (r) => r.fulfill({ status: 404, body: "" }));
  else if (!LIVE || LOCAL_LIB) await page.route(SHARED_URL, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: LIB_BODY }));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.SUNCHASER && window.SUNCHASER.lock());
  return { ctx, page, errors };
}
const box = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height }; }, sel);
const st = (page) => page.evaluate(() => ({ state, panel: SUNCHASER.panel(), active: SUNCHASER.chrome() && SUNCHASER.chrome().active(),
  pauseShown: !document.getElementById("ovPause").classList.contains("hidden") && getComputedStyle(document.getElementById("ovPause")).visibility === "visible",
  panelShown: !document.getElementById("ovPanel").classList.contains("hidden") }));

for (const vp of [{ width: 360, height: 740 }, { width: 390, height: 844 }]) {
  console.log(`\n[shared chrome ${vp.width}x${vp.height}]`);
  const { ctx, page, errors } = await open("served", vp);
  const H = vp.height, W = vp.width;
  // (i)
  const hd = await box(page, "header[data-game-chrome=header]"), nv = await box(page, "nav[data-game-chrome=footer]");
  check("(i) header along the top edge, full width", hd && hd.top <= 1 && hd.w >= W * 0.99, JSON.stringify(hd));
  check("(i) header carries the HUD (resources)", await page.evaluate(() => document.querySelector("header[data-game-chrome=header]").contains(document.getElementById("hud")) && /\d/.test(document.getElementById("hDist").textContent)));
  check("(i) footer tabs along the bottom edge, full width", nv && Math.abs(nv.bottom - H) <= 1 && nv.w >= W * 0.99, JSON.stringify(nv));
  const tabs = await page.evaluate(() => [...document.querySelectorAll("nav[data-game-chrome=footer] button")].map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, top: r.top, h: r.height, cur: b.getAttribute("aria-current") }; }));
  check("(i) 3 tabs 逐日/紀錄/設定 on one row, each >=44px", tabs.length === 3 && tabs.map((t) => t.t).join("/") === "逐日/紀錄/設定" && tabs.every((t) => t.h >= 44 && Math.abs(t.top - tabs[0].top) < 1), JSON.stringify(tabs));
  check("(i) exactly one current tab (逐日)", tabs.filter((t) => t.cur === "page").length === 1 && tabs[0].cur === "page");
  // (ii)
  const mt = await box(page, "#meters"), tc = await box(page, "#btnJump"), lk = await box(page, "#btnLock");
  check("(ii) meters sit below the header", mt.top >= hd.bottom, `meters ${mt.top} header ${hd.bottom}`);
  check("(ii) JUMP/DASH sit above the tabs", tc.bottom <= nv.top, `jump ${tc.bottom} tabs ${nv.top}`);
  check("(ii) focus lock stays on top of the header (reachable)", await page.evaluate(() => { const b = document.getElementById("btnLock").getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!e && !!e.closest("#btnLock"); }) && lk.top < hd.bottom);
  check("(ii) start plaque sits between header and tabs", await page.evaluate(() => { const p = document.querySelector("#ovStart .plaque").getBoundingClientRect(), h = document.getElementById("dgcHeader").getBoundingClientRect(), n = document.getElementById("dgcTabs").getBoundingClientRect(); return p.top >= h.bottom && p.bottom <= n.top; }));
  // (vi) before the run
  const vis = (sel) => page.evaluate((q) => getComputedStyle(document.querySelector(q)).visibility, sel);
  const howTo = await page.evaluate(() => { const d = document.getElementById("howTo"), b = d && d.querySelector("summary"); return d && { tag: d.tagName, open: d.open, sum: b && b.getBoundingClientRect().height, prose: d.querySelector("[data-i=ctrls]").textContent }; });
  check("(vi) T7 how-to prose sits in a closed <details> with a visible summary", howTo && howTo.tag === "DETAILS" && !howTo.open && howTo.sum >= 24 && /空格/.test(howTo.prose), JSON.stringify(howTo));
  check("(vi) T7 no how-to prose left on the start plaque surface", await page.evaluate(() => [...document.querySelectorAll("#ovStart [data-i=ctrls]")].every((e) => e.closest("details#howTo"))));
  check("(vi) T11 meters + DASH/JUMP hidden under the start plaque", (await vis("#meters")) === "hidden" && (await vis("#touch")) === "hidden");
  // (iii)
  await page.click("#btnStart"); await page.waitForTimeout(400);
  check("(iii) run started on 逐日", (await st(page)).state === "run");
  check("(vi) T11 meters + DASH/JUMP shown once the run starts", (await vis("#meters")) === "visible" && (await vis("#touch")) === "visible");
  const fv = await page.evaluate(() => document.getElementById("floodVal").textContent);
  check("(vi) T12 flood meter prints the gap (N m / 迫近), never a bare placeholder", /^\d+ m$|迫近/.test(fv), fv);
  await page.click("#dgcTab-records"); await page.waitForTimeout(150);
  let s = await st(page);
  check("(iii) 紀錄 mid-run pauses the run and opens the panel", s.state === "pause" && s.panel === "records" && s.panelShown && s.active === "records", JSON.stringify(s));
  check("(iii) one plaque at a time (pause plaque hidden under the panel)", !s.pauseShown, JSON.stringify(s));
  const dist0 = await page.evaluate(() => distM); await page.waitForTimeout(400);
  check("(iii) the sim is frozen while on another tab", (await page.evaluate(() => distM)) === dist0);
  await page.click("#dgcTab-run"); await page.waitForTimeout(150);
  s = await st(page);
  check("(iii) 逐日 closes the panel and shows the pause plaque (resume on purpose)", s.state === "pause" && !s.panel && !s.panelShown && s.pauseShown && s.active === "run", JSON.stringify(s));
  await page.click("#btnResume"); await page.waitForTimeout(150);
  check("(iii) resume continues the same run", (await st(page)).state === "run" && (await page.evaluate(() => distM)) >= dist0);
  await page.click("#dgcTab-settings"); await page.keyboard.press("Escape"); await page.waitForTimeout(100);
  s = await st(page);
  check("(iii) Esc closes a panel back to 逐日 (paused, not resumed)", !s.panel && s.active === "run" && s.state === "pause", JSON.stringify(s));
  // (iv)
  await page.evaluate(() => { best = 1234; bestShards = 56; shardBalance = 78; });
  await page.click("#dgcTab-records"); await page.waitForTimeout(100);
  check("(iv) 紀錄 prints the saved records", await page.evaluate(() => document.getElementById("rBest").textContent === "1234 m" && document.getElementById("rShards").textContent === "56" && document.getElementById("rBal").textContent === "78"));
  await page.click("#dgcTab-settings"); await page.waitForTimeout(100);
  await page.click("#btnSound2");
  check("(iv) 設定 sound toggles the one sound state (both buttons agree)", await page.evaluate(() => soundOn === false && document.getElementById("btnSound").textContent === "♪ OFF" && document.getElementById("btnSound2").textContent === "♪ OFF"));
  await page.click("#pSettings .langBtn"); await page.waitForTimeout(100);
  const en = await page.evaluate(() => [LANG, [...document.querySelectorAll(".dgc-tab")].map((b) => b.textContent).join("/"), document.getElementById("dgcTabs").getAttribute("aria-label")]);
  check("(iv) language cycle relabels the tabs", en[0] === "en" && en[1] === "Run/Records/Settings" && en[2] === "Main", JSON.stringify(en));
  check("(iv) no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

{
  console.log("\n[shared chrome fails to load]");
  const { ctx, page, errors } = await open("missing");
  const m = await page.evaluate(() => { const b = document.getElementById("chromeMissing"); if (!b) return null; const r = b.getBoundingClientRect(); return { txt: b.textContent, bottom: r.bottom, h: r.height, vis: getComputedStyle(b).visibility }; });
  check("(v) the tab row says the chrome failed (no silent missing nav)", m && m.vis === "visible" && m.h >= 44 && Math.abs(m.bottom - 740) <= 1 && /reload|重新載入/.test(m.txt), JSON.stringify(m));
  check("(v) JUMP/DASH stay clear of the error row", (await box(page, "#btnJump")).bottom <= 740 - 52 + 1);
  await page.click("#btnStart"); await page.waitForTimeout(300);
  check("(v) the game still starts", (await page.evaluate(() => state)) === "run");
  check("(v) no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await browser.close(); if (server) server.close();
console.log(`\n${passed} ok, ${failed} failed`);
if (failed) { console.log("game-chrome FAILED"); process.exit(1); }
console.log("game-chrome ok");
