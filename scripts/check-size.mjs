// Fails if the Worker bundle would exceed the Free plan's size limit.
// Cloudflare's docs disagree (3 MiB gzip per OpenNext vs 64 MiB uncompressed per the limits page),
// so we hold ourselves to the stricter 3 MiB gzip, measured on what wrangler would actually upload.
import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, statSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { gzipSync } from "node:zlib";

const LIMIT = 3 * 1024 * 1024;
const web = resolve(import.meta.dirname, "../apps/web");
const out = mkdtempSync(join(tmpdir(), "uh-size-"));
execSync(`pnpm exec wrangler deploy --dry-run --outdir ${out}`, { cwd: web, stdio: "ignore" });
let raw = 0, gz = 0;
const walk = (p) => p.endsWith('.map') ? 0 : statSync(p).isDirectory() ? readdirSync(p).forEach((f) => walk(join(p, f))) : ((b) => { raw += b.length; gz += gzipSync(b).length; })(readFileSync(p));
walk(out);
rmSync(out, { recursive: true, force: true });
const mb = (n) => (n / 1024 / 1024).toFixed(2);
console.log(`worker bundle: ${mb(raw)} MiB raw, ${mb(gz)} MiB gzip (limit ${mb(LIMIT)} MiB gzip)`);
if (gz > LIMIT) { console.error("✗ Worker too large for the Free plan"); process.exit(1); }
