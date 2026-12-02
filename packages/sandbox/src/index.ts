/**
 * Host side: run code in a fresh module Web Worker. Client-only; never import from server code.
 */
import type { ExecuteInput, ExecuteOutput } from "./core";
import type { TestResult } from "./runner";

export type { ExecuteInput, ExecuteOutput, Files } from "./core";
export type { TestResult } from "./runner";
export type { TraceEvent } from "@underhood/sim";

export const HARD_TIMEOUT_MS = 10_000;

export function runInSandbox(
  input: ExecuteInput,
  opts: { onResult?: (r: TestResult) => void; createWorker?: () => Worker; timeoutMs?: number } = {},
): Promise<ExecuteOutput> {
  const worker = opts.createWorker?.() ?? new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const t0 = performance.now();
  return new Promise((resolve) => {
    const finish = (out: ExecuteOutput) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(out);
    };
    const timer = setTimeout(
      () =>
        finish({ results: [], events: [], logs: [], error: "the loop never finished", loopNeverFinished: true, durationMs: Math.round(performance.now() - t0) }),
      opts.timeoutMs ?? HARD_TIMEOUT_MS,
    );
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === "ready") worker.postMessage(input);
      else if (m.type === "result") opts.onResult?.(m.result);
      else if (m.type === "done") finish(m.output);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      finish({ results: [], events: [], logs: [], error: e.message || "sandbox crashed", loopNeverFinished: false, durationMs: Math.round(performance.now() - t0) });
    };
  });
}
