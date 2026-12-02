// Copies the design agent's final icon files (design/brand) into Next.js file conventions.
// Outputs are gitignored: design/brand is the single source.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const repo = resolve(import.meta.dirname, "../../..");
const brand = (p) => resolve(repo, "design/brand", p);
const app = (p) => resolve(import.meta.dirname, "../app", p);
const pub = (p) => resolve(import.meta.dirname, "../public/icons", p);

mkdirSync(resolve(import.meta.dirname, "../public/icons"), { recursive: true });
copyFileSync(brand("icon.svg"), app("icon.svg"));
copyFileSync(brand("favicon.ico"), app("favicon.ico"));
copyFileSync(brand("png/apple-touch-icon.png"), app("apple-icon.png"));
for (const f of ["icon-maskable-192.png", "icon-maskable-512.png", "icon-512.png"])
  copyFileSync(brand(`png/${f}`), pub(f));
copyFileSync(brand("icon-small.svg"), pub("icon-small.svg"));
copyFileSync(brand("icon-mono.svg"), pub("icon-mono.svg"));
console.log("brand: synced design/brand -> app/ and public/icons/");

// Monaco, self-hosted from static assets (client-only; never in the Worker bundle).
import { cpSync, existsSync } from "node:fs";
const monacoSrc = resolve(import.meta.dirname, "../node_modules/monaco-editor/min/vs");
const monacoDst = resolve(import.meta.dirname, "../public/monaco/vs");
if (!existsSync(monacoDst)) cpSync(monacoSrc, monacoDst, { recursive: true });
console.log("monaco: public/monaco/vs ready");
