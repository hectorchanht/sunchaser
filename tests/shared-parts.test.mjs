// Sun Chaser coverage burn 2027-01-01: the shared Dawn parts the page wires in, in a real browser.
//   analytics  off everywhere but the live host; what it sends there is anonymous; Do-Not-Track, opt-out and reset work
//   lang       ?lang= and the fleet's saved language open the game in that language; the button writes the choice back
//   theme      the Settings switch flips, saves and follows another tab
//
// No event ever reaches PostHog: sendBeacon is replaced before the page boots and the ingest host is blocked as well.
// lang and theme load the real shared libs from dawnstudio.app, so those two need the network.
//
//   node tests/shared-parts.test.mjs             (SUNCHASER_ROOT=/path/to/site serves another copy)
import { startSuite } from "./harness.mjs";

const KNOWN_BUGS = [
  "theme: with the shared lib down the switch is hidden or still works",
];
const { check, openPage, stop, report } = await startSuite(KNOWN_BUGS);
const J = JSON.stringify;
const LIVE = "https://sunchaser.dawnstudio.app";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const only = (lib) => new RegExp(`^https://dawnstudio\\.app/(?!lib/${lib}/)`);   // block every shared lib but this one

// Runs before the page: keep each beacon instead of sending it. window.__beacon: "ok" | "refuse" | "throw"
function trap() {
  window.__sent = []; window.__beacon = "ok";
  navigator.sendBeacon = (url, blob) => {
    if (window.__beacon === "throw") throw new Error("beacon blocked");
    if (window.__beacon === "refuse") return false;
    window.__sent.push(blob.text().then((t) => ({ url, body: JSON.parse(t) }))); return true;
  };
}
const NO_INGEST = /^https:\/\/(dawnstudio\.app|[a-z0-9.-]*posthog\.com)\//;
// The page as the live host serves it, beacons trapped. `extra`: more script to run before the page.
async function openLive(extra = "", opts = {}) {
  const o = await openPage({ at: LIVE, block: NO_INGEST, init: { content: `(${trap})();${extra}` }, ...opts });
  const posts = [];
  o.page.on("request", (r) => { if (/posthog/.test(r.url()) && r.method() === "POST") posts.push({ url: r.url(), body: r.postDataJSON() }); });
  return { ...o, posts };
}
// every batch trapped so far, after a flush, flattened to its events
async function sent(page) {
  const batches = await page.evaluate(() => { DA.flush(); return Promise.all(window.__sent); });
  return { batches, events: batches.flatMap((b) => b.body.batch) };
}
const names = (s) => s.events.map((e) => e.event);
const ids = (page) => page.evaluate(() => ({ anon: localStorage.getItem("dawn-anon-id"), last: localStorage.getItem("dawn-last-visit"), off: localStorage.getItem("dawn-analytics-off"), enabled: DA._state.enabled }));

async function offHostSuite() {
  console.log("\n[analytics: not the live host]");
  for (const [what, at] of [["local", null], ["a preview host", "https://abc123.sunchaser.pages.dev"]]) {
    const { ctx, page } = await openLive("", { at });
    await page.evaluate(() => { DA.track("milestone", {}); setTimeout(() => { throw new Error("local boom"); }, 0); return new Promise((r) => setTimeout(r, 50)); });
    const s = await sent(page), i = await ids(page);
    check(`analytics: ${what} sends nothing and stores no ID`, s.batches.length === 0 && !i.anon && !i.last && !i.enabled, J([names(s), i]));
    await ctx.close();
  }
}

async function liveSuite() {
  console.log("\n[analytics: live host]");
  const { ctx, page, posts, errors } = await openLive();
  let s = await sent(page);
  const first = s.events[0], anon = (await ids(page)).anon;
  check("analytics: a first visit sends one session_start to the fleet's project", J(names(s)) === J(["session_start"]) && s.batches[0].url === "https://us.i.posthog.com/batch/" && /^phc_/.test(s.batches[0].body.api_key), J(s.batches));
  check("analytics: it names this game and the page language", first.properties.game === "sunchaser" && first.properties.product_type === "game" && first.properties.lang === await page.evaluate(() => document.documentElement.lang) && first.properties.is_returning === false, J(first));
  check("analytics: the ID is a random UUID kept for the next visit", UUID.test(anon) && first.distinct_id === anon, J([anon, first.distinct_id]));

  await page.evaluate(() => DA.track("milestone", { milestone_id: "m", $ip: "1.2.3.4", $set: { email: "x" }, $process_person_profile: true }));
  await page.evaluate(() => {
    const boom = () => { throw new Error('bad "my secret" for joe@example.com id 1234567 at https://x.test/p?token=abc'); };
    return new Promise((r) => { setTimeout(boom, 0); setTimeout(boom, 5); Promise.reject(new TypeError("late")); setTimeout(r, 60); });
  });
  s = await sent(page);
  const mile = s.events.find((e) => e.event === "milestone"), errs = s.events.filter((e) => e.event === "error").map((e) => e.properties);
  check("analytics: a caller cannot smuggle in an IP or a person property", mile && mile.properties.milestone_id === "m" && !("$set" in mile.properties), J(mile));
  check("analytics: every event hides the IP and makes no person profile", s.events.length >= 4 && s.events.every((e) => e.properties.$ip === "0.0.0.0" && e.properties.$geoip_disable === true && e.properties.$process_person_profile === false && e.distinct_id === anon), J(s.events));
  const thrown = errs.filter((e) => e.error_kind === "error");
  check("analytics: an uncaught error is sent once, without quoted text, e-mail, long number or query", thrown.length === 1 && thrown[0].message === 'Error: bad "..." for [email] id # at https://x.test/p', J(errs));
  check("analytics: an unhandled rejection is sent too", errs.some((e) => e.error_kind === "rejection" && e.message === "TypeError: late"), J(errs));
  await page.evaluate(() => new Promise((r) => { for (let i = 0; i < 9; i++) setTimeout(() => { throw new Error("flood " + "abcdefghi"[i]); }, i); setTimeout(r, 80); }));
  s = await sent(page);
  check("analytics: at most 5 errors per page load", names(s).filter((n) => n === "error").length === 5, J(names(s)));

  await page.evaluate(() => { window.__beacon = "refuse"; DA.track("milestone", { milestone_id: "fallback" }); DA.flush(); });
  for (let i = 0; i < 20 && !posts.length; i++) await page.waitForTimeout(50);
  check("analytics: a refused beacon falls back to a POST", posts.length === 1 && posts[0].body.batch[0].properties.milestone_id === "fallback", J(posts));
  const before = errors.length;
  const ran = await page.evaluate(() => { window.__beacon = "throw"; window.fetch = () => { throw new Error("fetch blocked"); }; DA.track("milestone", {}); DA.flush(); startRun(); return state; });
  check("analytics: a blocker that throws does not stop the game", ran === "run" && errors.length === before, J([ran, errors.slice(before)]));
  await ctx.close();
}

async function returnSuite() {
  console.log("\n[analytics: leaving, returning, reset]");
  const { ctx, page } = await openLive();
  const anon = (await ids(page)).anon;
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  let s = await sent(page);
  const end = s.events.find((e) => e.event === "session_end");
  check("analytics: leaving sends what is queued plus session_end with a coarse duration", J(names(s)) === J(["session_start", "session_end"]) && end.properties.duration_s === "<60", J(s.events));
  await page.evaluate(() => localStorage.setItem("dawn-last-visit", String(Date.now() - 3.5 * 86400000)));
  await page.reload({ waitUntil: "load" });
  s = await sent(page);
  const back = s.events.find((e) => e.event === "return_visit");
  check("analytics: the next visit keeps the ID and counts the days away", J(names(s)) === J(["session_start", "return_visit"]) && back.properties.days_since_last === 3 && back.properties.is_returning && back.distinct_id === anon, J(s.events));
  const fresh = await page.evaluate(() => { const id = DA.resetId(); DA.track("milestone", {}); return id; });
  s = await sent(page);
  const last = s.events[s.events.length - 1];
  check("analytics: a reset gives a new random ID and a new session", UUID.test(fresh) && fresh !== anon && last.distinct_id === fresh && last.properties.is_returning === false && last.properties.session_id !== back.properties.session_id && (await ids(page)).anon === fresh, J([anon, fresh, last]));
  await ctx.close();
}

async function optOutSuite() {
  console.log("\n[analytics: opting out]");
  const tryAll = (page) => page.evaluate(() => { DA.track("milestone", {}); window.dispatchEvent(new Event("pagehide")); });
  const dnt = await openLive('Object.defineProperty(Navigator.prototype, "doNotTrack", { get: () => "1" });');
  await tryAll(dnt.page);
  let s = await sent(dnt.page), i = await ids(dnt.page);
  check("analytics: Do-Not-Track sends nothing and stores no ID", s.batches.length === 0 && !i.anon && !i.last, J([names(s), i]));
  await dnt.ctx.close();

  const { ctx, page } = await openLive();
  await page.evaluate(() => DA.setOptOut(true));
  s = await sent(page); i = await ids(page);
  check("analytics: opting out deletes the ID and says so once", J(names(s)) === J(["session_start", "analytics_optout"]) && !i.anon && i.off === "1", J([names(s), i]));
  await tryAll(page);
  check("analytics: nothing is sent after an opt-out", (await sent(page)).events.length === 2);
  await page.reload({ waitUntil: "load" }); await tryAll(page);
  s = await sent(page); i = await ids(page);
  check("analytics: the opt-out holds on the next visit", s.batches.length === 0 && !i.anon, J([names(s), i]));
  await page.evaluate(() => DA.setOptOut(false));
  await page.reload({ waitUntil: "load" });
  check("analytics: opting in again works from the next visit", J(names(await sent(page))) === J(["session_start"]));
  await ctx.close();
}

async function langSuite() {
  console.log("\n[lang]");
  const openLang = (path, saved = {}) => openPage({ path, block: only("dawn-lang"),
    // only on the first load, so a reload shows what the page itself saved
    init: { content: `if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const [k, v] of Object.entries(${J(saved)})) localStorage.setItem(k, v); }` } });
  const read = (page) => page.evaluate(() => ({ lang: LANG, html: document.documentElement.lang, howto: document.querySelector('#pSettings [data-i="langlab"]').textContent, own: localStorage.getItem(LANG_KEY), fleet: localStorage.getItem("dawn-lang"), q: new URLSearchParams(location.search).get("lang") }));
  const labels = {};
  for (const [what, path, saved, want, html] of [
    ["?lang=en", "?lang=en", {}, "en", "en"],
    ["?lang=ja over a saved Korean", "?lang=ja", { "dawn-lang": "ko", zhuri_lang: "ko" }, "ja", "ja"],
    ["the fleet's saved Korean", "", { "dawn-lang": "ko" }, "ko", "ko"],
    ["?lang=zh-Hans, which the game lacks,", "?lang=zh-Hans", {}, "zh", null],
    ["?lang=fr, which the game lacks,", "?lang=fr", {}, "zh", null],
    ["no choice at all", "", {}, "zh", null],
  ]) {
    const { ctx, page, errors } = await openLang(path, saved);
    const s = await read(page);
    labels[want] = s.howto;
    check(`lang: ${what} opens in ${want}`, s.lang === want && (html ? s.html === html : /^zh/.test(s.html)) && errors.length === 0, J([s, errors]));
    await ctx.close();
  }
  check("lang: the four languages really print four different texts", new Set(Object.values(labels)).size === 4, J(labels));

  const { ctx, page } = await openLang("?lang=en");
  await page.evaluate(() => document.querySelector("#pSettings .langBtn").click());
  await page.waitForFunction(() => localStorage.getItem("dawn-lang") === "ja", null, { timeout: 3000 }).catch(() => {});
  let s = await read(page);
  check("lang: the button saves the choice for the game, the fleet and the address bar", s.lang === "ja" && s.own === "ja" && s.fleet === "ja" && s.q === "ja", J(s));
  await page.reload({ waitUntil: "load" });
  s = await read(page);
  check("lang: the choice survives a reload of a ?lang= link", s.lang === "ja", J(s));
  await ctx.close();

  const off = await openPage({ init: () => localStorage.setItem("zhuri_lang", "ko") });
  s = await read(off.page);
  check("lang: with the shared lib down the game's own saved language still opens", s.lang === "ko" && s.html === "ko" && off.errors.length === 0, J([s, off.errors]));
  await off.ctx.close();
}

async function themeSuite() {
  console.log("\n[theme]");
  const read = (page) => page.evaluate(() => ({ theme: document.documentElement.dataset.theme, on: document.getElementById("themeBtn").getAttribute("aria-checked"), saved: localStorage.getItem("dawn-theme") }));
  const flip = (page) => page.evaluate(() => document.getElementById("themeBtn").click());
  const opts = { block: only("dawn-theme") };
  const { ctx, page, errors } = await openPage(opts);
  let s = await read(page);
  check("theme: a first visit is dark, switch off", s.theme === "dark" && s.on === "false", J(s));
  const { page: other } = await openPage({ ...opts, ctx });
  await flip(page); s = await read(page);
  check("theme: the switch turns on light and saves it", J(s) === J({ theme: "light", on: "true", saved: "light" }), J(s));
  await other.waitForFunction(() => document.documentElement.dataset.theme === "light", null, { timeout: 3000 }).catch(() => {});
  s = await read(other);
  check("theme: another open tab follows", s.theme === "light" && s.on === "true", J(s));
  await page.reload({ waitUntil: "load" }); s = await read(page);
  check("theme: a reload stays light, switch on", s.theme === "light" && s.on === "true", J(s));
  await flip(page); s = await read(page);
  check("theme: the switch goes back to dark", s.theme === "dark" && s.on === "false" && s.saved === "dark", J(s));
  check("theme: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();

  const down = await openPage();
  await flip(down.page); s = await read(down.page);
  const hidden = await down.page.evaluate(() => { const b = document.getElementById("themeBtn"); return b.hidden || b.disabled || getComputedStyle(b).display === "none"; });
  check("theme: with the shared lib down the switch is hidden or still works", hidden || (s.theme === "light" && s.on === "true"), J({ ...s, hidden }));
  await down.ctx.close();
}

try {
  await offHostSuite();
  await liveSuite();
  await returnSuite();
  await optOutSuite();
  await langSuite();
  await themeSuite();
} finally {
  await stop();
}
report();
