// Sun Chaser coverage burn 2027-01-01 (second run): can the road always be run, and does the result plaque stay right.
//   pairs   two obstacles at the closest spacing the spawner allows can both be avoided without a dash
//   road    whole random minutes of road have a clean line through them, on every tier
//   arcs    every shard arc gives a shard to a jump, also beside an obstacle: never pure bait
//   result  changing the language or opening a tab over the result plaque keeps it right
//
// How pairs and road work: the real update() runs the road once with an untouchable runner and the hit boxes are
// recorded; a search picks jumps on a 1/15 s grid (no finer timing is ever asked of the player); then the real
// update() plays that plan with a mortal runner. Only the replay decides the check.
//
//   node tests/game-road.test.mjs             (SUNCHASER_ROOT=/path/to/site serves another copy)
import { startSuite, halt } from "./harness.mjs";

const KNOWN_BUGS = [
  "result: changing the language on the plaque translates the cause of the fall too",
];
const { check, openMounted: open, stop, report } = await startSuite(KNOWN_BUGS);
const J = JSON.stringify;

// A halted page on the narrowest phone, with the road tools in it
async function openRoad() {
  const o = await open({ viewport: { width: 320, height: 640 } });
  await halt(o.page);
  await o.page.evaluate(() => {
    const DT = 1 / 60, GRID = 4, real = Math.random;
    soundOn = false; updateHUD = () => {};   // neither moves the run, and both are slow over a million steps
    window.__rolls = (seq, fn) => { let n = 0; Math.random = () => (n < seq.length ? seq[n++] : 0.5); try { return fn(); } finally { Math.random = real; } };
    window.__seed = (a, fn) => { Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; try { return fn(); } finally { Math.random = real; } };
    window.__start = (tier, dist) => { state = "ready"; setDifficulty(tier); __safeRun(); distM = dist; };
    // spawnObstacle rolls: kind, (bird height), spacing, phase. spacing 0 = the closest next spawn
    window.__KINDS = { rock: [0], thorn: [0.4], lowBird: [0.9, 0], highBird: [0.9, 0.999] };
    window.__spawn = (kind) => __rolls([...__KINDS[kind], 0, 0], spawnObstacle);

    // run `frames` steps untouchable; `before(f)` may spawn. Keeps each new obstacle and every frame's hit boxes
    window.__record = (frames, before) => {
      const seen = new Set(), born = [], boxes = [], d0 = distM;
      for (let f = 0; f < frames; f++) {
        before(f);
        P.invuln = 9; P.stam = 100; floodGap = CFG.floodSafe; sunM = CFG.sunStart; SHARDS = []; update(DT);
        for (const o of OBS) if (!seen.has(o)) { seen.add(o); born.push({ f, o: { ...o, hit: false, grazed: false } }); }
        boxes.push(OBS.map((o) => [o.x + o.w * 0.22, o.w * 0.56, o.y + o.h * 0.25, o.h * 0.75]));
      }
      return { born, boxes, d0 };
    };
    // the frames to jump on, or null with the frame where every line ends
    window.__plan = ({ boxes }) => {
      const free = (f, y) => boxes[f].every(([x, w, top, h]) => !(P.x + 6 < x + w && P.x + 34 > x && groundY + y - 52 < top + h && groundY + y > top));
      let now = [{ y: 0, vy: 0, n: 0, at: null }];
      for (let f = 0; f < boxes.length; f++) {
        const next = new Map();
        for (const s of now) for (const go of f % GRID ? [0] : [0, 1]) {
          let { y, vy, n, at } = s;
          if (go) { if (y >= 0) { vy = -CFG.jumpV; n = 1; } else if (n < 2) { vy = -CFG.jump2V; n = 2; } else continue; at = { f, at }; }
          if (y < 0 || vy < 0) { vy += CFG.gravity * DT; y += vy * DT; if (y >= 0) { y = 0; vy = 0; n = 0; } }
          const k = y.toFixed(1) + "/" + vy.toFixed(0) + "/" + n;
          if (!next.has(k) && free(f, y)) next.set(k, { y, vy, n, at });
        }
        if (!next.size) return { dead: f };
        now = [...next.values()];
      }
      const jumps = []; for (let a = now[0].at; a; a = a.at) jumps.unshift(a.f);
      return { jumps };
    };
    // the same road, a mortal runner, the real collisions: how many obstacles were hit
    window.__replay = (tier, { born, boxes, d0 }, jumps) => {
      __start(tier, d0);
      const plan = new Set(jumps); let b = 0, hits = 0;
      for (let f = 0; f < boxes.length; f++) {
        if (plan.has(f)) jump();
        P.stam = 100; floodGap = CFG.floodSafe; sunM = CFG.sunStart; SHARDS = []; update(DT);
        hits += OBS.filter((o) => o.hit).length; OBS = OBS.filter((o) => !o.hit);
        for (; b < born.length && born[b].f === f; b++) OBS.push({ ...born[b].o });
      }
      return hits;
    };
    window.__clean = (tier, rec) => { const p = __plan(rec); return p.jumps ? { hits: __replay(tier, rec, p.jumps), jumps: p.jumps.length } : p; };
  });
  return o;
}

async function pairSuite() {
  console.log("\n[pairs]");
  const { ctx, page, errors } = await openRoad();
  const s = await page.evaluate(() => {
    const out = [];
    for (const tier of DIFF_IDS) for (const pace of ["slowest", "fastest"]) for (const mode of ["run", "dash"])
      for (const a of Object.keys(__KINDS)) for (const b of Object.keys(__KINDS)) {
        __start(tier, pace === "fastest" ? 1e5 : 0);
        let wait = 0, first = null, gap = 0;
        const rec = __record(300, (f) => {
          if (f === 0) {
            if (mode === "dash") P.dashT = 0.01;   // spawned on the last instant of a dash: the shortest wait there is
            __spawn(a); wait = spawnT; spawnT = 1e9; P.dashT = 0; first = OBS[0];
          } else if (wait > 0 && (wait -= 1 / 60) <= 0) { __spawn(b); spawnT = 1e9; gap = OBS[OBS.length - 1].x - first.x; }
        });
        out.push({ id: [tier, pace, mode, a, b].join(" "), mode, born: rec.born.length, gap: Math.round(gap), ...__clean(tier, rec) });
      }
    return out;
  });
  for (const [mode, name] of [["run", "pairs: any two obstacles at the closest spacing can both be avoided"], ["dash", "pairs: also when the first one appeared during a dash"]]) {
    const all = s.filter((r) => r.mode === mode), bad = all.filter((r) => r.hits !== 0);
    check(name, all.length === 96 && all.every((r) => r.born === 2) && !bad.length, `${bad.length} of ${all.length}: ` + J(bad.slice(0, 6)));
  }
  check("pairs: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function roadSuite() {
  console.log("\n[road]");
  const { ctx, page, errors } = await openRoad();
  for (const tier of ["normal", "hard", "inferno"]) {
    const s = await page.evaluate((t) => [0, 3000, 1e5].flatMap((dist) => [1, 2, 3, 4].map((seed) => {
      __start(t, dist); spawnT = 1.1;
      const rec = __seed(seed, () => __record(3600, () => {}));
      return { dist, seed, born: rec.born.length, ...__clean(t, rec) };
    })), tier);
    const bad = s.filter((r) => r.hits !== 0);
    check(`road: ${tier} — 12 random minutes each have a clean line, no dash needed`, s.every((r) => r.born > 20) && !bad.length, J(bad));
  }
  check("road: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function arcSuite() {
  console.log("\n[arcs]");
  const { ctx, page, errors } = await openRoad();
  const s = await page.evaluate(() => {
    const out = [];
    for (const tier of ["normal", "inferno"]) for (const dist of [0, 1e5]) for (const count of [0, 0.999]) for (const height of [0, 0.5, 0.999]) for (const beside of ["", "rock", "thorn", "highBird"]) {
      let most = 0, n = 0;
      // stay down, one jump, or a jump and a second one in the air; the first on a 1/30 s grid, the second on a 1/15 s grid
      for (let first = -1; first < 80 && !most; first += 2) for (let second = 0; second <= (first < 0 ? 0 : 40); second += 4) {
        __start(tier, dist);
        if (beside) __spawn(beside);
        spawnT = 1e9;
        __rolls([count, height], spawnShardArc); n = SHARDS.length;
        let hit = false;
        for (let f = 0; f < 130 && !hit && SHARDS.length + OBS.length; f++) {
          if (f === first || (second && f === first + second)) jump();
          P.stam = 100; update(1 / 60); hit = OBS.some((o) => o.hit);
        }
        if (!hit) most = Math.max(most, shardsGot);
      }
      out.push({ tier, dist, height, beside, n, most });
    }
    return out;
  });
  // Not asked: a whole arc in one go (no line found: 1 to 4 of its 3 to 5 shards), and the arc in front of a low bird
  // (at top speed no line without a dash was found). Both are tuning, noted in the audit.
  const alone = s.filter((r) => !r.beside), paired = s.filter((r) => r.beside);
  const none = (rows) => rows.filter((r) => r.most < 1);
  check("arcs: every arc gives a shard to a jump, at every height and pace", alone.length === 24 && !none(alone).length, J(none(alone)));
  check("arcs: so does an arc beside a rock, a thorn or a high bird, without a hit", paired.length === 72 && !none(paired).length, J(none(paired)));
  check("arcs: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

async function resultSuite() {
  console.log("\n[result]");
  const { ctx, page, errors } = await open({ reducedMotion: "reduce" });
  const read = () => page.evaluate(() => ({ cause: ["overKicker", "overTitle", "deathLine"].map((i) => el(i).textContent), nums: ["oDist", "oShard", "oSuns", "oBest"].map((i) => el(i).textContent), shown: !__hidden("ovOver"), again: el("btnAgain").getAttribute("aria-label") || el("btnAgain").textContent.trim(), state }));
  const fall = async (lang, cause = "flood") => {
    await page.evaluate(([l, c]) => { setLang(l); __safeRun(); distM = 321.9; shardsGot = 5; sunsCaught = 2; best = 900; gameOver(c); }, [lang, cause]);
    await page.waitForFunction(() => CER && CER.done);
    return read();
  };
  const dry = await fall("en", "thirst"), words = await page.evaluate(() => ({ flood: [T.en.overFloodK, T.en.overFloodT, T.en.deathFlood(321)], thirst: [T.en.overThirstK, T.en.overThirstT, T.en.deathThirst(321)] }));
  const ko = await fall("ko"), en = await fall("en");
  check("result: a fall to the flood and a fall to thirst each print their own cause", J(en.cause) === J(words.flood) && J(dry.cause) === J(words.thirst) && en.cause.every((t, i) => t !== dry.cause[i]), J([en.cause, dry.cause]));
  check("result: the plaque names the cause in the player's language", en.cause.every((t, i) => t && t !== ko.cause[i]) && en.cause[2].includes("321 m") && ko.cause[2].includes("321 m"), J([en.cause, ko.cause]));
  // the Settings tab is open over the plaque; its button goes through the same setLang
  await page.evaluate(() => { onTab("settings"); setLang("ko"); });
  const over = await page.evaluate(() => ({ panel: !__hidden("ovPanel"), state }));
  await page.evaluate(() => toRunTab());
  const back = await read();
  check("result: a tab opened over the plaque leads back to the same numbers", over.panel && over.state === "over" && back.shown && back.state === "over" && J(back.nums) === J(["321 m", "5", "2", "900 m"]), J([over, back]));
  check("result: changing the language on the plaque relabels its button", back.again === ko.again && back.again !== en.again, J([en.again, back.again]));
  check("result: changing the language on the plaque translates the cause of the fall too", J(back.cause) === J(ko.cause), J(back.cause));
  check("result: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

try {
  await pairSuite();
  await roadSuite();
  await arcSuite();
  await resultSuite();
} finally {
  await stop();
}
report();
