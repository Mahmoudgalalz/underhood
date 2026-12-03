/**
 * Sandbox suite in headless Chromium: bundles the real worker, runs it through runInSandbox in a
 * page, and checks mission 2 (solution passes everything; each flawed variant passes the visible
 * acceptance tests and fails a hidden detector; under 2 s), network
 * lockdown, and the hard stop on an infinite loop.
 */
import { build } from "esbuild";
import { createServer } from "node:http";
import { chromium } from "playwright";
import { missionContent } from "@underhood/content/server";
import { generateDrill } from "../../game/src/drills";

const bundle = async (entry: string) =>
  (await build({ entryPoints: [entry], bundle: true, format: "esm", write: false, platform: "browser", target: "es2022" })).outputFiles[0]!.text;
const worker = await bundle(new URL("../src/worker.ts", import.meta.url).pathname);
const host = await bundle(new URL("../src/index.ts", import.meta.url).pathname);
const m2 = missionContent.find((m) => m.id === "m2-forgotten-await")!;

const server = createServer((req, res) => {
  const body = req.url === "/worker.js" ? worker : req.url === "/host.js" ? host : "<!doctype html><script type=module>import * as s from '/host.js'; window.sandbox = s;</script>";
  res.writeHead(200, { "content-type": req.url?.endsWith(".js") ? "text/javascript" : "text/html" }).end(body);
}).listen(0);
const port = (server.address() as { port: number }).port;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`http://localhost:${port}/`);
await page.waitForFunction(() => (window as any).sandbox);

const run = (input: unknown, timeoutMs?: number) =>
  // string body: tsx's keepNames helpers don't exist in the page
  page.evaluate(
    `window.sandbox.runInSandbox(${JSON.stringify(input)}, { createWorker: () => new Worker("/worker.js", { type: "module" }), timeoutMs: ${timeoutMs ?? "undefined"} })`,
  ) as Promise<any>;

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? "✓" : "✗"} ${msg}`);
  if (!ok) failures++;
};

const t0 = Date.now();
const all = { ...m2.tests, ...m2.detectors };
const sol = await run({ files: m2.solutionFiles, tests: all });
const total = Object.values(all).join("\n").match(/\bit\(/g)!.length;
check(sol.results.length === total && sol.results.every((r: any) => r.status === "pass"), `mission 2 solution passes (${sol.results.filter((r: any) => r.status === "pass").length}/${sol.results.length})`);
for (const v of m2.patchVariants) {
  const acc = await run({ files: v.files, tests: m2.tests });
  const det = await run({ files: v.files, tests: m2.detectors });
  const accFailed = acc.results.filter((r: any) => r.status === "fail").length;
  const detFailed = det.results.filter((r: any) => r.status === "fail").length;
  check(accFailed === 0 && (v.flaws.length ? detFailed > 0 : detFailed === 0), `mission 2 ${v.id} (${v.flaws.join(", ") || "clean"}): acceptance ${accFailed} failing, detectors ${detFailed} failing`);
}
const runs = 1 + 2 * m2.patchVariants.length;
const elapsed = Date.now() - t0;
check(elapsed < 2000 * runs, `mission 2 runs: ${elapsed} ms total, ${Math.round(elapsed / runs)} ms per run`);
check(sol.events.length > 0 && sol.events.every((e: any) => ["stack", "micro", "macro"].includes(e.queue)), `trace events streamed (${sol.events.length})`);

// Every mission's reference solution passes in a real browser (catches browser-only quirks).
for (const m of missionContent) {
  const out = await run({ files: m.solutionFiles, tests: { ...m.tests, ...m.detectors } });
  const bad = out.results.filter((r: any) => r.status !== "pass");
  check(out.results.length > 0 && bad.length === 0, `${m.id} solution passes in Chromium${bad.length ? `: ${bad.map((r: any) => `${r.name} (${r.error})`).join("; ")}` : ""}`);
}

// Order drills: the browser's real output agrees with the generator's model (drills-check.ts runs 240 in Node).
{
  let agree = 0;
  const wrong: string[] = [];
  for (const difficulty of [1, 2, 3] as const)
    for (let i = 0; i < 10; i++) {
      const seed = (Math.imul(i + 101, 2654435761) ^ difficulty) >>> 0;
      const d = generateDrill(seed, difficulty);
      const out = await run({ files: { "main.ts": d.code }, entry: "main.ts" });
      if (out.logs.join(" ") === d.answer.join(" ")) agree++;
      else wrong.push(`seed ${seed}/${difficulty}: model ${d.answer.join(" ")}, Chromium ${out.logs.join(" ")}`);
    }
  check(!wrong.length, `order drills match Chromium (${agree}/30)${wrong.length ? `: ${wrong.join("; ")}` : ""}`);
}

const net = await run({ files: { "m.ts": "export function main() { console.log(typeof fetch, typeof XMLHttpRequest, typeof WebSocket, typeof indexedDB); }" }, entry: "m.ts" });
check(net.logs[0] === "undefined undefined undefined undefined", `network and storage removed: ${net.logs[0]}`);

const t1 = Date.now();
const spin = await run({ files: { "m.ts": "export function main() { while (true) {} }" }, entry: "m.ts" }, 1500);
check(spin.loopNeverFinished && Date.now() - t1 < 3000, `infinite loop hard-stopped: "${spin.error}"`);

await browser.close();
server.close();
if (failures) process.exit(1);
console.log("sandbox browser suite: all green");
