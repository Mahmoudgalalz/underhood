// CI rule: no hand-written hex colors in app code. Colors come from design tokens.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const repo = resolve(import.meta.dirname, "..");
const scan = ["apps", "packages"];
const skip = /(node_modules|\.next|\.open-next|\.wrangler|\/generated\/|\/public\/|tokens\.placeholder\.json|\/migrations\/)/;
const exts = /\.(tsx?|jsx?|css|mjs)$/;
const hex = /#(?:[0-9a-fA-F]{3,4}){1,2}\b/g;
const bad = [];
const walk = (p) => {
  if (skip.test(p)) return;
  const s = statSync(p);
  if (s.isDirectory()) return readdirSync(p).forEach((f) => walk(join(p, f)));
  if (!exts.test(p)) return;
  readFileSync(p, "utf8").split("\n").forEach((line, i) => {
    for (const m of line.matchAll(hex)) {
      if (/&#|\burl\(#|href="#|#[0-9]+\b(?![0-9a-fA-F])/.test(line.slice(Math.max(0, m.index - 6), m.index + m[0].length + 1)) && !/[a-fA-F]/.test(m[0])) continue;
      bad.push(`${relative(repo, p)}:${i + 1}: ${m[0]}`);
    }
  });
};
scan.forEach((d) => walk(join(repo, d)));
if (bad.length) { console.error(`✗ Hex colors outside generated token files:\n${bad.join("\n")}`); process.exit(1); }
console.log("hex check: clean");
