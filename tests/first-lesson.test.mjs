// Sun Chaser — the first lesson (shared DawnTeach; spec: dawn-ai canon/Fleet-Mode-Specs.md §1).
// Fails if broken:
//   (a) a new player gets no lesson, a step ends without its own event, dash or jade is taught before the flood is near or stamina is half
//       gone (canon: teaching is event-triggered), or the bar is over 44px, leaves the 320px screen or covers a control or a meter;
//   (b) the flood comes closer than the bar prints while a step shows, or the limit stays after it;
//   (c) skipping or doing it does not end it, a reload shows it again, or a player with a record gets it.
//   node first-lesson.test.mjs [--live] [--shot out.png]
import { startSuite } from "./harness.mjs";

const { check, openPage, stop, report } = await startSuite();
const live = process.argv.includes("--live"), shot = process.argv.includes("--shot") && process.argv.at(-1);
const errors = [];
async function open(seed = {}) {
  const o = await openPage({ lesson: true, block: /posthog|cloudflareinsights/, viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
  if (live) await o.page.goto("https://sunchaser.dawnstudio.app/", { waitUntil: "load" });
  o.page.on("pageerror", (e) => errors.push(String(e)));
  await o.page.evaluate((s) => { localStorage.clear(); for (const k in s) localStorage.setItem(k, s[k]); }, seed);
  return boot(o.page);
}
async function boot(page) {
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => window.DawnTeach && document.getElementById("dgcTab-run"));
  await page.tap("#btnStart");
  // only the test moves the clock; obstacles and jade come from the test alone
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; window.__go = (n) => { for (let i = 0; i < n; i++) { hitstop = 0; P.stam = 100; spawnT = 1e9; update(.02); } }; OBS = []; SHARDS = []; __go(1); });
  await page.waitForTimeout(400);
  return page;
}
const strip = (page) => page.evaluate(() => {
  const e = document.querySelector("#teach .dtc"); if (!e || e.hidden || !e.checkVisibility({ visibilityProperty: true })) return null;
  const r = e.getBoundingClientRect(), hit = (q) => q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
  return { step: TEACH.step, h: r.height, cap: parseInt(e.querySelector(".dtc-cap").textContent.replace(/\D+/, "")), said: e.querySelector("[role=status]").textContent, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0,
    covers: [...document.querySelectorAll("button,[role=button],.meter")].filter((b) => !e.contains(b) && b.checkVisibility({ visibilityProperty: true }) && hit(b.getBoundingClientRect())).map((b) => b.id || b.className), lit: document.querySelector(".dtc-target")?.id };
});
const metres = (page) => page.evaluate(() => floodGap / CFG.pxPerM);

let page = await open(), s = await strip(page);
check("(a) a new player's first run starts with the jump step", s && s.step === "jump" && s.lit === "btnJump" && !!s.said, JSON.stringify(s));
check("(a) the bar is at most 44px, inside the 320px screen and covers nothing", s && s.inside && s.h <= 44 && !s.covers.length, JSON.stringify(s));
if (shot) await page.screenshot({ path: shot });
await page.evaluate(() => { for (let i = 0; i < 300; i++) { P.crashT = 1; distM = 10; __go(1); } });
check("(a) the near flood waits for the jump step to end", (await strip(page))?.step === "jump");
check(`(b) six seconds of crashing leave the flood at the printed ${s?.cap} m`, s && Math.abs((await metres(page)) - s.cap) < .01 && (await page.evaluate(() => state)) === "run", await metres(page));
await page.evaluate(() => { P.crashT = 0; P.invuln = 0; jump(); __go(80); });
check("(a) a jump over nothing ends no step", (await strip(page))?.step === "jump");
await page.evaluate(() => { OBS.push({ kind: "rock", x: P.x - 70, y: groundY - 38, w: 60, h: 38, hit: true, grazed: false, warned: 0, ph: 0 }); __go(2); });
check("(a) a rock that was hit ends no step", (await strip(page))?.step === "jump");
await page.evaluate(() => { OBS = [{ kind: "rock", x: P.x - 62, y: groundY - 38, w: 60, h: 38, hit: false, grazed: false, warned: 0, ph: 0 }]; __go(2); });
check("(a) a cleared rock ends the jump step; the flood was near, so the dash is next", (await strip(page))?.step === "dash");
await page.evaluate(() => { P.dashCd = 0; dash(); __go(1); });
check("(a) a dash ends the dash step, and jade is not taught yet", (await strip(page)) === null);
await page.evaluate(() => { P.stam = 49; update(.001); });
check("(a) half the stamina gone teaches jade", (await strip(page))?.step === "jade");
await page.evaluate(() => { SHARDS.push({ x: P.x + 11, y: groundY - 38, taken: false, ph: 0 }); __go(2); });
check("(a) picking up jade ends the jade step", (await strip(page)) === null);
await page.evaluate(() => { P.dashT = 0; for (let i = 0; i < 100 && state === "run"; i++) { P.crashT = 1; __go(1); } });
check("(b) the limit is gone after the lesson", (await metres(page)) < s?.cap, await metres(page));
await boot(page);
check("(c) a reload does not teach again", (await strip(page)) === null);
await page.close();

page = await open();
await page.evaluate(() => { OBS = [{ kind: "rock", x: P.x - 62, y: groundY - 38, w: 60, h: 38, hit: false, grazed: false, warned: 0, ph: 0 }]; __go(100); });
check("(a) a clean run is taught the jump and nothing else", (await strip(page)) === null);
await page.close();

page = await open();
await page.tap("[data-dtc-skip]");
check("(c) one tap on the skip button ends it", (await strip(page)) === null);
await boot(page);
check("(c) a skipped lesson stays skipped after a reload", (await strip(page)) === null);
await page.close();

page = await open({ zhuri_best_m: "320" });
check("(c) a player with a record is not taught", (await strip(page)) === null);
check("no page errors", !errors.length, errors.join());
await stop();
report();
