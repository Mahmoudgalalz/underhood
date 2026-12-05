/**
 * Environment-agnostic execution core. The Web Worker (worker.ts) calls it in the browser;
 * the content check calls it in Node. Player code never runs on a server in production.
 */
import { transform } from "sucrase";
import { createApi, TIME_SCALE } from "./api";
import { createRunner, type TestResult } from "./runner";
import { installTrace, LoopNeverFinished } from "./trace";
import type { TraceEvent } from "@underhood/sim";

export type Files = Record<string, string>;
export interface ExecuteInput {
  /** Player / patch source files, e.g. { "shipping.ts": "..." }. At most 3. */
  files: Files;
  /** Test files. Omit to just run `entry`. */
  tests?: Files;
  /** File to run when there are no tests (e.g. the ownership "predict the output" snippet). */
  entry?: string;
  testTimeoutMs?: number;
  /**
   * "mission": player timers (setTimeout, setInterval, AbortSignal.timeout) run on the api's scaled
   * clock, so `setTimeout(abort, 5000)` lasts as long as a 5000 ms request. "real": they don't.
   * Default: mission when any file uses the Harbor's HTTP layer (api.http / api.route), else real,
   * so The Loop's timer-order lessons keep real 0 ms timers.
   */
  clock?: "real" | "mission";
}
export interface ExecuteOutput {
  results: TestResult[];
  events: TraceEvent[];
  logs: string[];
  error?: string;
  loopNeverFinished: boolean;
  durationMs: number;
}

// Captured before the trace shim swaps the global: host plumbing must never go through traced promises.
const NativePromise = Promise;
const normalize = (spec: string) => spec.replace(/^\.\//, "").replace(/\.(ts|js)$/, "");

export function compile(source: string, filename: string): string {
  return transform(source, { transforms: ["typescript", "imports"], filePath: filename, production: true }).code;
}

export async function execute(input: ExecuteInput, g: any = globalThis, hooks: { onResult?: (r: TestResult) => void } = {}): Promise<ExecuteOutput> {
  const t0 = performance.now();
  let overflowReject: (e: Error) => void = () => {};
  const overflow = new NativePromise<never>((_, rej) => (overflowReject = rej));
  overflow.catch(() => {});
  const sources: Files = { ...input.files, ...(input.tests ?? {}) };
  const missionClock = input.clock ? input.clock === "mission" : Object.values(sources).some((src) => /\bapi\.(?:http|route)\b/.test(src));
  const { tracer, uninstall } = installTrace(g, { onOverflow: () => overflowReject(new LoopNeverFinished()), timeScale: missionClock ? TIME_SCALE : 1 });
  const runner = createRunner({ ...tracer.raw, testTimeoutMs: input.testTimeoutMs, onResult: hooks.onResult });
  const api = createApi(tracer.raw, { emit: (type, queue, id, label) => tracer.emit(type, queue, id, label) });

  const compiled = new Map<string, string>();
  const cache = new Map<string, { exports: unknown }>();
  const builtins: Record<string, unknown> = { api: { api, default: api }, vitest: runner.api };

  const requireFrom = (spec: string): unknown => {
    if (spec in builtins) return builtins[spec];
    const key = normalize(spec);
    const file = Object.keys(sources).find((f) => normalize(f) === key);
    if (!file) throw new Error(`Cannot find module '${spec}'`);
    const hit = cache.get(file);
    if (hit) return hit.exports;
    if (!compiled.has(file)) compiled.set(file, compile(sources[file]!, file));
    const module = { exports: {} as unknown };
    cache.set(file, module);
    // eslint-disable-next-line no-new-func
    new Function("require", "module", "exports", compiled.get(file)!)(requireFrom, module, module.exports);
    return module.exports;
  };

  // Unhandled rejections from player code are part of the lesson (mission 4): record, don't crash.
  const onUnhandled = (reason: unknown, ev?: { preventDefault(): void }) => {
    ev?.preventDefault();
    const msg = (reason as Error)?.message ?? String(reason);
    tracer.logs.push(`[unhandled rejection] ${msg}`);
    tracer.emit("error", "micro", "unhandled", `unhandled rejection: ${msg}`);
  };
  const browserHandler = (e: PromiseRejectionEvent) => onUnhandled(e.reason, e);
  const nodeHandler = (r: unknown) => onUnhandled(r);
  const proc = (g as any).process;
  if (typeof g.addEventListener === "function") g.addEventListener("unhandledrejection", browserHandler);
  else proc?.on?.("unhandledRejection", nodeHandler);

  let error: string | undefined;
  let results: TestResult[] = [];
  try {
    const work = (async () => {
      if (input.tests && Object.keys(input.tests).length) {
        for (const f of Object.keys(input.tests)) requireFrom(f);
        results = await runner.run();
      } else if (input.entry) {
        const out = requireFrom(input.entry) as { default?: unknown; main?: () => unknown };
        const main = typeof out.main === "function" ? out.main : typeof out.default === "function" ? (out.default as () => unknown) : undefined;
        if (main) await main();
        // let queued timers/microtasks drain (scaled clock keeps this short)
        await new NativePromise((r) => tracer.raw.setTimeout(r, 50));
      }
    })();
    await NativePromise.race([work, overflow]);
    // let stray timers from flawed code finish so their errors are captured in this run
    await new NativePromise((r) => tracer.raw.setTimeout(r, 60));
  } catch (e) {
    error = (e as Error)?.message ?? String(e);
  } finally {
    uninstall();
    if (typeof g.removeEventListener === "function") g.removeEventListener("unhandledrejection", browserHandler);
    else proc?.off?.("unhandledRejection", nodeHandler);
  }
  return {
    results,
    events: tracer.events,
    logs: tracer.logs,
    error,
    loopNeverFinished: tracer.overflowed,
    durationMs: Math.round(performance.now() - t0),
  };
}
