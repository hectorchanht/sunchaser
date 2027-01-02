// Lists names in index.html that nothing seems to use: CSS classes, functions, variables, CFG keys.
// A hint list, not a gate (always exit 0): check each hit by hand. Classes made by the shared libs (dg, dgc-*,
// dawn-lock-toggle) show up here although they are used.
//
//   node tests/unused.mjs
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
const selectors = css.replace(/\{[^{}]*\}/g, "{}");
const rest = html.replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
const words = new Set(rest.match(/[\w-]+/g));
const names = (text, re) => [...new Set([...text.matchAll(re)].map((m) => m[1]))];
const once = (n) => html.match(new RegExp("(?<![\\w$])" + n.replace(/\$/g, "\\$") + "(?![\\w$])", "g")).length === 1;
const cfg = html.match(/CFG\s*=\s*\{[\s\S]*?\n\};/);
if (!cfg) throw new Error("CFG block not found in index.html; update the pattern");

console.log("css classes:", names(selectors, /\.([a-zA-Z][\w-]*)/g).filter((c) => !words.has(c)));
console.log("functions:  ", names(rest, /function\s+([\w$]+)/g).filter(once));
console.log("variables:  ", names(rest, /\b(?:var|let|const)\s+([\w$]+)/g).filter(once));
console.log("CFG keys:   ", names(cfg[0], /(\w+)\s*:/g).filter(once));
