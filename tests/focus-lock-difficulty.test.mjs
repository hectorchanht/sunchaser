// Sun Chaser seam tests — GAME FOCUS LOCK + difficulty doctrine (audit 2026-12-07).
// Fails if broken:
//   (i)   the lock toggle is present (>=44px hit, >=22px icon) and its icon swaps on tap
//   (ii)  while locked the surface does not scroll / shift
//   (iii) a round start sets locked; a round end releases
//   (iv)  the top difficulty changes the named numbers (and the plaque prints them)
// plus: the lock is the ONE shared lib loaded by URL (served copy MD5-pinned), the page carries no vendored copy,
//       and when the shared URL fails the corner says so (red "!") instead of a silent game with no lock.
//
//   node tests/focus-lock-difficulty.test.mjs            local (static server on the repo)
//   node tests/focus-lock-difficulty.test.mjs --live     https://sunchaser.dawnstudio.app/ (+ live MD5 == repo, screenshot)
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const LIVE_URL = "https://sunchaser.dawnstudio.app/";
const SHARED_URL = "https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js";
const VENDOR_MD5 = /* the served shared lib */ "fd113e641c27d4d26cdbea4f57fedc34"; // DawnFocusLock 1.0.0
const md5 = (b) => createHash("md5").update(b).digest("hex");

let failed = 0, passed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); }
}

// ---------- static checks ----------
const LIB_BODY = Buffer.from(await (await fetch(SHARED_URL, { cache: "no-store" })).arrayBuffer());
check("shared lib served at " + SHARED_URL + " + MD5 pinned", md5(LIB_BODY) === VENDOR_MD5, md5(LIB_BODY));
check("repo carries no vendored lock copy", !/vendor\/dawn-focus-lock/.test(readFileSync(join(ROOT, "index.html"), "utf8")) && !existsSync(join(ROOT, "vendor", "dawn-focus-lock.js")));

let base, server;
if (LIVE) {
  base = LIVE_URL;
  const live = Buffer.from(await (await fetch(LIVE_URL, { cache: "no-store" })).arrayBuffer());
  const repo = readFileSync(join(ROOT, "index.html"));
  check("live index.html MD5 == repo", md5(live) === md5(repo), `live ${md5(live)} repo ${md5(repo)}`);
  check("live page carries no vendored lock copy", !/vendor\/dawn-focus-lock/.test(live.toString("utf8")));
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

// sharedMode: "live" (whatever the network gives), "missing" (shared 404 -> red "!" in the corner), "served" (shared answers with v1)
async function open(sharedMode) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  if (sharedMode === "missing") await page.route(SHARED_URL, (r) => r.fulfill({ status: 404, body: "" }));
  if (sharedMode === "served") await page.route(SHARED_URL, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: LIB_BODY }));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.SUNCHASER && window.SUNCHASER.lock());
  return { ctx, page, errors };
}

const lockState = (page) => page.evaluate(() => {
  const b = document.getElementById("btnLock");
  return { state: b.getAttribute("data-state"), icon: b.querySelector("svg").getAttribute("data-state"), pressed: b.getAttribute("aria-pressed"), locked: window.SUNCHASER.lock().locked() };
});

async function suite(label, sharedMode) {
  console.log(`\n[${label}]`);
  const { ctx, page, errors } = await open(sharedMode);

  // (i) present, sized, icon swaps on tap
  const box = await page.locator("#btnLock").boundingBox();
  const icon = await page.locator("#btnLock svg").boundingBox();
  check("(i) lock toggle present on the game surface", !!box && (await page.locator("#wrap > #btnLock").count()) === 1);
  check("(i) hit area >= 44x44", box && box.width >= 44 && box.height >= 44, JSON.stringify(box));
  check("(i) icon >= 22px", icon && icon.width >= 22 && icon.height >= 22, JSON.stringify(icon));
  check("(i) top-right corner", box && box.y < 40 && box.x + box.width > 390 - 60, JSON.stringify(box));
  const s0 = await lockState(page);
  check("(i) starts unlocked on the title", s0.state === "unlocked" && s0.icon === "unlocked" && !s0.locked, JSON.stringify(s0));
  await page.locator("#btnLock").tap();
  const s1 = await lockState(page);
  check("(i) one tap -> locked, icon swaps", s1.state === "locked" && s1.icon === "locked" && s1.pressed === "true" && s1.locked, JSON.stringify(s1));
  await page.locator("#btnLock").tap();
  const s2 = await lockState(page);
  check("(i) tap again -> unlocked, icon swaps back", s2.state === "unlocked" && s2.icon === "unlocked" && !s2.locked, JSON.stringify(s2));
  check("(i) tapping the lock did not start a run", (await page.evaluate(() => state)) === "ready");

  // (iii) round start auto-locks
  await page.locator("#btnStart").tap();
  await page.waitForFunction(() => state === "run");
  const s3 = await lockState(page);
  check("(iii) round start sets locked", s3.locked && s3.icon === "locked", JSON.stringify(s3));

  // (ii) while locked, nothing scrolls or shifts
  const before = await page.evaluate(() => ({ sy: scrollY, sx: scrollX, wrap: JSON.stringify(document.getElementById("wrap").getBoundingClientRect()), hud: JSON.stringify(document.getElementById("hud").getBoundingClientRect()) }));
  const blocked = await page.evaluate(() => {
    const cv = document.getElementById("game");
    const t = new Touch({ identifier: 1, target: cv, clientX: 200, clientY: 400 });
    const tm = new TouchEvent("touchmove", { touches: [t], targetTouches: [t], changedTouches: [t], bubbles: true, cancelable: true });
    cv.dispatchEvent(tm);
    const wh = new WheelEvent("wheel", { deltaY: 600, bubbles: true, cancelable: true });
    cv.dispatchEvent(wh);
    window.scrollTo(0, 500); document.documentElement.scrollTop = 500;
    return { touch: tm.defaultPrevented, wheel: wh.defaultPrevented, htmlOverflow: getComputedStyle(document.documentElement).overflow };
  });
  await page.mouse.wheel(0, 800);
  await page.waitForTimeout(150);
  const after = await page.evaluate(() => ({ sy: scrollY, sx: scrollX, wrap: JSON.stringify(document.getElementById("wrap").getBoundingClientRect()), hud: JSON.stringify(document.getElementById("hud").getBoundingClientRect()) }));
  check("(ii) touchmove on the surface is blocked while locked", blocked.touch);
  check("(ii) wheel on the surface is blocked while locked", blocked.wheel);
  check("(ii) page overflow hidden while locked", blocked.htmlOverflow === "hidden", blocked.htmlOverflow);
  check("(ii) page did not scroll", after.sy === 0 && after.sx === 0 && before.sy === 0, JSON.stringify(after));
  check("(ii) surface + HUD did not shift", after.wrap === before.wrap && after.hud === before.hud);
  check("(ii) no overlay appeared mid-round", await page.evaluate(() => [...document.querySelectorAll(".overlay")].every((o) => o.classList.contains("hidden") || o.classList.contains("leaving"))));

  // manual unlock mid-round is respected; it never lets the surface shift either (one-screen law)
  await page.locator("#btnLock").tap();
  check("(iii) manual unlock mid-round respected", !(await lockState(page)).locked && (await page.evaluate(() => state)) === "run");
  await page.locator("#btnLock").tap();

  // round end releases (so result cards can scroll)
  await page.evaluate(() => { P.stam = 0.0001; });
  await page.waitForFunction(() => state === "over");
  check("(iii) round end releases the lock", !(await lockState(page)).locked);

  // next round re-locks
  await page.evaluate(() => { finishCeremony(); });
  await page.waitForSelector("#ovOver:not(.hidden)");
  await page.locator("#btnAgain").tap();
  await page.waitForFunction(() => state === "run");
  check("(iii) next round start re-locks", (await lockState(page)).locked);

  // quit releases
  await page.evaluate(() => togglePause());
  await page.locator("#btnQuit").tap();
  check("(iii) quit to start releases the lock", !(await lockState(page)).locked && (await page.evaluate(() => state)) === "ready");

  check("no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function difficultySuite() {
  console.log("\n[difficulty]");
  const { ctx, page, errors } = await open(LIVE ? "live" : "served");
  await page.evaluate(() => localStorage.removeItem("zhuri_difficulty"));
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => window.SUNCHASER);

  const normal = await page.evaluate(() => ({ ...window.SUNCHASER.CFG }));
  // the original tuning, pinned: 平路 must stay byte-for-byte the pre-difficulty game
  const ORIGINAL = { baseSpeed: 250, speedPerM: 0.055, maxSpeed: 660, stamDrain: 2.1, shardStam: 4, crashStam: 25, crashSlowTime: 0.85, sunSpeed: 8.2, floodCrash: 150, floodDash: 190, floodDrift: 6 };
  check("(iv) default tier is 平路 = original numbers", Object.entries(ORIGINAL).every(([k, v]) => normal[k] === v), JSON.stringify(normal));
  await page.waitForTimeout(1400); // plaque entrance animation settles
  const optH = await page.evaluate(() => [...document.querySelectorAll("#ovStart .diffopt")].map((o) => o.getBoundingClientRect().height));
  check("(iv) selector on the start plaque, 3 tiers, >=44px", optH.length === 3 && optH.every((h) => h >= 44), JSON.stringify(optH));
  const plaqueNormal = await page.locator("#rulesBox").textContent();

  await page.locator('.diffopt[data-diff="inferno"]').tap();
  const top = await page.evaluate(() => ({ ...window.SUNCHASER.CFG }));
  const NAMED = ["baseSpeed", "maxSpeed", "speedPerM", "stamDrain", "crashStam", "crashSlowTime", "sunSpeed", "floodCrash"];
  check("(iv) top tier changes every named number", NAMED.every((k) => top[k] !== normal[k]), NAMED.map((k) => `${k}:${normal[k]}->${top[k]}`).join(" "));
  check("(iv) top tier is harder on each axis", top.baseSpeed > normal.baseSpeed && top.maxSpeed > normal.maxSpeed && top.stamDrain > normal.stamDrain && top.crashStam > normal.crashStam && top.shardStam < normal.shardStam && top.floodCrash > normal.floodCrash && top.floodDrift < normal.floodDrift);
  check("(iv) top tier named in the game's voice (十日並出)", (await page.locator('.diffopt[data-diff="inferno"]').getAttribute("aria-label")) === "十日並出");
  check("(iv) radio state follows the pick", (await page.locator('.diffopt[data-diff="inferno"]').getAttribute("aria-checked")) === "true");
  const plaqueTop = await page.locator("#rulesBox").textContent();
  check("(iv) plaque prints the top-tier numbers", plaqueTop !== plaqueNormal && plaqueTop.includes("−" + top.stamDrain) && plaqueTop.includes("−" + top.crashStam) && plaqueTop.includes(top.sunSpeed + " m/s"), plaqueTop.replace(/\n/g, " | "));

  // the run actually uses them: speed at start
  await page.locator("#btnStart").tap();
  await page.waitForFunction(() => state === "run");
  const sp = await page.evaluate(() => speedPx());
  check("(iv) the run uses the top-tier speed", sp >= top.baseSpeed && sp < normal.maxSpeed + 400 && sp > normal.baseSpeed, String(sp));
  check("(iv) difficulty cannot change mid-round", await page.evaluate(() => setDifficulty("normal") === false && window.SUNCHASER.difficulty() === "inferno"));

  // persists across reloads
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => window.SUNCHASER);
  check("(iv) choice persists across reload", await page.evaluate(() => window.SUNCHASER.difficulty() === "inferno" && window.SUNCHASER.CFG.stamDrain === window.SUNCHASER.DIFFS.inferno.stamDrain));

  {
    const tag = LIVE ? "live" : "local";
    await page.evaluate(() => { setDifficulty("normal"); });
    const dir = join(ROOT, "tests", "screenshots"); mkdirSync(dir, { recursive: true });
    await page.waitForTimeout(1400);
    await page.screenshot({ path: join(dir, tag + "-390x844-start.png") });
    await page.locator('.diffopt[data-diff="inferno"]').tap();
    await page.locator("#btnStart").tap();
    await page.waitForTimeout(900);
    await page.screenshot({ path: join(dir, tag + "-390x844-run-locked.png") });
    console.log("  screenshots -> tests/screenshots/" + tag + "-390x844-*.png");
  }
  await page.evaluate(() => localStorage.removeItem("zhuri_difficulty"));
  check("no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// shared URL down: no silent half-game — the corner shows a red "!" (tap reloads), no page error
async function missingCheck() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route(SHARED_URL, (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => !!window.SUNCHASER, null, { timeout: 8000 }).catch(() => {});
  const m = await page.evaluate(() => { const b = document.getElementById("btnLock"); if (!b) return null; const r = b.getBoundingClientRect();
    return { missing: b.getAttribute("data-dfl-missing"), text: b.textContent.trim(), w: r.width, h: r.height, right: innerWidth - r.right, top: r.top }; });
  check("shared URL missing → corner shows the red \"!\" (no silent game without a lock)", !!m && m.missing === "true" && m.text === "!" && m.w >= 44 && m.top < 80 && m.right < 80, JSON.stringify(m));
  check("shared URL missing → no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

try {
  if (LIVE) await suite("live: lock", "live");
  else { await missingCheck(); await suite("lock — shared URL served", "served"); }
  await difficultySuite();
} finally {
  await browser.close();
  if (server) server.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
