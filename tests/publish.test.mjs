// Sun Chaser publish gate: functions/_middleware.js serves the allowlist and nothing else.
// Cloudflare Pages uploads the whole repo, so a break here puts notes, tests and CI files on the public site,
// or takes a site file (icon, manifest) down. The shared dawn-publish CI checks the lists; this runs the function.
// No deps, no network: node tests/publish.test.mjs      SUNCHASER_ROOT=<dir> checks another copy
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(process.env.SUNCHASER_ROOT || join(dirname(fileURLToPath(import.meta.url)), ".."));
const read = (f) => readFileSync(join(ROOT, f), "utf8");
let passed = 0, failed = 0;
const check = (name, ok, detail = "") => { ok ? passed++ : failed++; console.log((ok ? "  ok   " : "  FAIL ") + name + (!ok && detail ? " — " + detail : "")); };

// Pages bundles the bare JSON imports; Node wants them inline. Everything else is the shipped source.
const src = read("functions/_middleware.js").replace(/^import (\w+) from '\.\.\/([\w.-]+\.json)';$/gm, (_, name, file) => `const ${name} = ${read(file)};`);
const { onRequest, isPublic } = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const routes = JSON.parse(read("_routes.json")), HOST = "https://" + JSON.parse(read("dawn-publish.json")).host;

async function ask(path, method = "GET") {
  let passedOn = false; const fetched = [];
  const res = await onRequest({
    request: new Request(HOST + path, { method }),
    env: { ASSETS: { fetch: async (u) => { fetched.push(new URL(u).pathname); return new Response("NOT-FOUND-PAGE"); } } },
    next: async () => { passedOn = true; return new Response("SITE-FILE"); },
  });
  return { passedOn, fetched, res, body: await res.text() };
}
const refused = (a) => !a.passedOn && a.res.status === 404 && a.body === "NOT-FOUND-PAGE" && a.fetched.join() === "/404";

const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if ([".git", "node_modules", ".claude", ".codegraph"].includes(e.name)) continue;
    const f = join(dir, e.name);
    if (e.isDirectory()) walk(f); else files.push("/" + relative(ROOT, f).split(sep).join("/"));
  }
})(ROOT);

console.log("\n[allowlist]");
const wrong = [];
for (const p of routes.exclude) if (!(await ask(p)).passedOn) wrong.push(p);
check("every allowlisted path is served", routes.exclude.length > 0 && !wrong.length, wrong.join(" "));
const spellings = [];
for (const p of ["/index.html", "/index", "/404.html", "/?utm_source=x", "/og.png?v=2"]) if (!(await ask(p)).passedOn) spellings.push(p);
check("other spellings of a public page, and query strings, are served", !spellings.length, spellings.join(" "));
const onDisk = (p) => existsSync(join(ROOT, p === "/" ? "index.html" : p)) || existsSync(join(ROOT, p + ".html"));
check("every allowlisted path exists in the repo", routes.exclude.every(onDisk), routes.exclude.filter((p) => !onDisk(p)).join(" "));

console.log("\n[repo-only files]");
const allowed = new Set([...routes.exclude, "/index.html", "/404.html"]), repoOnly = files.filter((f) => !allowed.has(f)), leaked = [];
for (const f of repoOnly) if (!refused(await ask(encodeURI(f)))) leaked.push(f);
check(`all ${repoOnly.length} repo-only files answer the 404 page`, repoOnly.length > 10 && !leaked.length, leaked.join(" "));
const tricks = ["/README", "/tests", "/tests/", "/tests/index.html", "//README.md", "/%52EADME.md", "/tests/%2e%2e/README.md", "/readme.md", "/.git/config", "/.env", "/index.html/README.md", "/README.md?x=/og.png", "/README.md%23/og.png"], through = [];
for (const p of tricks) if (!refused(await ask(p))) through.push(p);
check("folder, encoded, dotted and suffixed spellings of them do too", !through.length, through.join(" "));

console.log("\n[404 answer]");
const get = await ask("/README.md"), head = await ask("/README.md", "HEAD"), h = get.res.headers;
check("it is HTML, never cached, and not sniffable", /^text\/html/.test(h.get("content-type")) && h.get("cache-control") === "no-store" && h.get("x-content-type-options") === "nosniff");
check("HEAD answers 404 with no body", head.res.status === 404 && head.body === "" && !head.passedOn);

console.log("\n[site needs]");
const html = read("index.html"), manifest = JSON.parse(read("manifest.webmanifest"));
const used = new Set([
  ...[...html.matchAll(/<(?:link|script|img)\b[^>]*?\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]),
  ...[...html.matchAll(/<meta\b[^>]*?\bcontent="(https?:[^"]+)"/g)].map((m) => m[1]),
  ...manifest.icons.map((i) => i.src), manifest.start_url,
].map((u) => new URL(u, HOST + "/")).filter((u) => u.origin === HOST).map((u) => u.pathname));
const missing = [...used].filter((p) => !isPublic(p) || !onDisk(p));
check(`all ${used.size} own files the page and manifest link to exist and are public`, used.size >= 5 && !missing.length, missing.join(" "));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
