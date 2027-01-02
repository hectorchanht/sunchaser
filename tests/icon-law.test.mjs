// Sun Chaser seam tests — game icon law (Hector 2026-12-24, conv-1771; fleet design lint T33 + T35).
// Fails if broken:
//   (i)   start / run / pause / settlement show glyph + number only, in all 4 languages at 320x640; the one word
//         allowed per plaque is its title. DOM text and canvas text are both read
//   (ii)  every glyph control keeps its word as the accessible name, and every glyph comes from the ONE shared lib
//   (iii) one HUD bar of <= 90px, nothing overlaps or leaves it at 5-digit distances, field >= 70% of the screen
//   (iv)  the words are not lost: the 玩法 tab prints rules, controls, legend, price note; it scrolls, also mid-run
//   (v)   shared glyph lib down, or an older cached copy without our ids = the words come back; never a blank button, never a page error
//   (vi)  impact pops print the number the sim applied
//
//   node tests/icon-law.test.mjs          local (static server on the repo)
//   node tests/icon-law.test.mjs --live   https://sunchaser.dawnstudio.app/
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const GLYPH_URL = "https://dawnstudio.app/lib/dawn-glyph/v1/dawn-glyph.js";
let failed = 0, passed = 0;
const check = (name, ok, detail = "") => { if (ok) { passed++; console.log("  ok   " + name); } else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); } };
const J = JSON.stringify;

let base = "https://sunchaser.dawnstudio.app/", server;
if (!LIVE) {
  const types = { ".html": "text/html", ".png": "image/png", ".webmanifest": "application/manifest+json" };
  server = createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
    const f = join(ROOT, p);
    if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": types[extname(f)] || "application/octet-stream" }); res.end(readFileSync(f));
  }).listen(0);
  base = `http://127.0.0.1:${server.address().port}/`;
}
const browser = await chromium.launch();
const LIB = await (await fetch(GLYPH_URL + "?v=test", { cache: "no-store" })).text();
async function open({ lib = "live" } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  if (lib === "down") await page.route(GLYPH_URL + "*", (r) => r.fulfill({ status: 404, body: "" }));
  if (lib === "old") await page.route(GLYPH_URL + "*", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: LIB.replace(/^    stamina: \{/m, "    staminaGone: {") }));
  await page.addInitScript(() => {
    window.__cv = new Set();
    for (const k of ["fillText", "strokeText"]) { const o = CanvasRenderingContext2D.prototype[k]; CanvasRenderingContext2D.prototype[k] = function (t, ...r) { __cv.add(String(t)); return o.call(this, t, ...r); }; }
    // letters left once numbers and their units are gone, on elements that are really shown
    window.__words = () => {
      const out = [], bare = (t) => t.replace(/\d[\d.,]*\s*(?:km\/h|m\/s|m)?/g, "").replace(/[^\p{L}]/gu, "");
      const w = document.createTreeWalker(document.getElementById("wrap"), NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode());) {
        const e = n.parentElement; let t = n.textContent.trim(); if (!t || /^(SCRIPT|STYLE)$/.test(e.tagName)) continue;
        if (e.classList.contains("unit")) t = "1 " + t;
        const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect();
        if (b.width < 2 || e.getBoundingClientRect().width < 2 || !e.checkVisibility({ visibilityProperty: true }) || e.closest("h1.title")) continue;
        if (bare(t)) out.push(t);
      }
      return out;
    };
  });
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.SUNCHASER && SUNCHASER.chrome() && document.getElementById("dawnRedeem"));
  return { ctx, page, errors };
}
// every event that pops something on the canvas, in one frame
const allPops = () => {
  P.x = 64; P.stam = 50; P.invuln = 0;
  OBS.length = 0; OBS.push({ kind: "rock", x: P.x, y: groundY - 38, w: 60, h: 38, hit: false, grazed: false, warned: 0, ph: 0 });
  SHARDS.push({ x: P.x + 11, y: groundY - 38, taken: false, ph: 0 }); update(0.0001);
  const crash = POPS.map((p) => p.text + "|" + p.glyph);
  P.dashCd = 0; dash(); OBS.push({ kind: "bird", x: P.x, y: groundY - 38, w: 52, h: 34, hit: false, grazed: false, warned: 0, ph: 0 }); update(0.0001);
  sunM = 0; update(0.0001); floodGap = 60; hitstop = 0; render(0.016);
  return { crash, want: "−" + CFG.crashStam + "|stamina", n: POPS.length };
};

try {
  for (const lang of ["zh", "en", "ja", "ko"]) {
    console.log(`\n[${lang}]`);
    const { ctx, page, errors } = await open();
    await page.evaluate((l) => setLang(l), lang);
    const words = async (name) => { const w = await page.evaluate(() => __words()); check(`(i) ${lang} ${name}: glyph + number only`, w.length === 0, J(w)); };
    await words("start");
    await page.evaluate(() => { buyStarterPack(); equipSkin(); }); await words("start, pack owned");
    const names = await page.evaluate(() => [...document.querySelectorAll("#wrap button, #wrap summary, #wrap [role=button], #wrap .gi[data-ia]")].filter((e) => !e.closest("#ovPanel")).map((e) => [e.id || e.className, e.getAttribute("aria-label")]));
    check(`(ii) ${lang}: every glyph carries its word as the accessible name`, names.length > 25 && names.every(([, a]) => a && !/undefined/.test(a)), J(names.filter(([, a]) => !a || /undefined/.test(a))));
    await page.click("#btnStart"); await page.waitForTimeout(400);
    const pops = await page.evaluate(allPops);
    await words("run");
    const canvas = await page.evaluate(() => [...__cv].filter((t) => /\p{L}/u.test(t)));
    check(`(i) ${lang} canvas: no word is painted (${pops.n} pops)`, pops.n >= 5 && canvas.length === 0, J(canvas));
    check(`(vi) ${lang}: a crash pops the stamina it cost`, pops.crash.includes(pops.want), J(pops));
    await page.evaluate(() => { floodGap = 400; if (state === "run") togglePause(); }); await words("pause");
    await page.evaluate(() => { togglePause(); gameOver("thirst"); }); await page.waitForSelector("#ovOver:not(.hidden)"); await page.evaluate(() => finishCeremony()); await words("settlement");
    await page.click("#overWhy summary");
    check(`(iv) ${lang}: the death line is one tap away`, await page.locator("#deathLine").isVisible() && await page.evaluate(() => /\d/.test(deathLine.textContent)));
    check(`(ii) ${lang}: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }

  console.log("\n[space + detail]");
  let { ctx, page, errors } = await open();
  check("(ii) one shared sprite, no private symbols, every reference resolves", await page.evaluate(() => document.querySelectorAll("svg[data-dawn-glyph-sprite]").length === 1 && [...document.querySelectorAll("symbol")].every((s) => s.closest("[data-dawn-glyph-sprite]")) && [...document.querySelectorAll("use")].every((u) => document.querySelector(u.getAttribute("href")))));
  await page.click("#btnStart"); await page.waitForTimeout(400);
  const hud = await page.evaluate(() => {
    distM = 98765; shardsGot = 999; updateHUD();
    const R = (e) => e.getBoundingClientRect(), h = R(document.getElementById("dgcHeader"));
    const kids = [...document.querySelectorAll("#hud > .pill, #hud > .btn, #btnLock")].map(R).filter((r) => r.width).sort((a, b) => a.left - b.left);
    let on = 0, n = 0; const st = document.createElement("style"); st.textContent = "#meters *,#touch *{pointer-events:auto!important}#flash{display:none}"; document.head.append(st);
    for (let x = 10; x < 320; x += 20) for (let y = 10; y < 640; y += 20) { n++; if (document.elementFromPoint(x, y).id === "game") on++; }
    return { bar: h.height, inside: kids.every((r) => r.left >= 0 && r.right <= 320), clear: kids.every((r, i) => !i || r.left >= kids[i - 1].right - 1), field: on / n, pause: R(document.getElementById("btnPause")).width };
  });
  check("(iii) one HUD bar <= 90px", hud.bar <= 90, J(hud));
  check("(iii) 5-digit distance: nothing overlaps or leaves the bar, pause keeps 44px", hud.inside && hud.clear && hud.pause >= 44, J(hud));
  check("(iii) battlefield >= 70% of the screen", hud.field >= 0.7, J(hud));
  await page.click("#dgcTab-info"); await page.waitForTimeout(500);
  const info = await page.evaluate(() => { const p = document.querySelector("#ovPanel .plaque"); p.scrollTop = 9999; return { t: document.getElementById("pInfo").innerText, scrolled: p.scrollTop > 0, end: document.querySelector(".series").getBoundingClientRect().bottom <= p.getBoundingClientRect().bottom, locked: SUNCHASER.lock().locked(), state }; });
  check("(iv) 玩法 prints rules, controls, legend and the no-charge price note", ["體力每秒", "空格", "十日並出", "US$0.99", "未接真付款", "夸父逐日"].every((w) => info.t.includes(w)), info.t.slice(0, 300));
  check("(iv) 玩法 opened mid-run pauses, frees the scroll lock and scrolls to its end", info.state === "pause" && !info.locked && info.scrolled && info.end, J({ ...info, t: 0 }));
  await page.click("#dgcTab-run"); await page.click("#btnResume");
  check("(iv) resuming takes the lock back", await page.evaluate(() => state === "run" && SUNCHASER.lock().locked()));
  check("no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();

  check("(v) the old-lib fixture really lacks an id the game needs", /^    stamina: \{/m.test(LIB));
  for (const lib of ["down", "old"]) {
    console.log(`\n[shared glyph lib ${lib}]`);
    ({ ctx, page, errors } = await open({ lib }));
    // the theme switch draws its sun and moon in the page itself, so no lib can blank it
    const blank = await page.evaluate(() => [...document.querySelectorAll("#wrap button:not(#btnLock), #wrap [role=button]")].filter((b) => !b.textContent.trim() && !(b.id === "themeBtn" && b.querySelector("svg.sun path"))).map((b) => b.id || b.className));
    check(`(v) lib ${lib}: every button falls back to its word`, blank.length === 0 && await page.evaluate(() => btnStart.textContent === "起跑"), J(blank));
    await page.click("#btnStart"); await page.waitForTimeout(400); await page.evaluate(allPops);
    check(`(v) lib ${lib}: the game still runs, no page error`, await page.evaluate(() => state === "run") && errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
} finally { await browser.close(); if (server) server.close(); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
