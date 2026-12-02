/// <reference lib="webworker" />
/**
 * Module Web Worker. One run per worker; the host terminates it afterwards (the hard 10 s stop).
 * Network and storage APIs are removed before any player code runs.
 */
import { execute, type ExecuteInput } from "./core";

for (const k of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "importScripts", "indexedDB", "caches", "Request", "Response"]) {
  try {
    Object.defineProperty(self, k, { value: undefined, configurable: false, writable: false });
  } catch {
    /* ignore */
  }
}

self.onmessage = async (e: MessageEvent<ExecuteInput>) => {
  const out = await execute(e.data, self, { onResult: (r) => self.postMessage({ type: "result", result: r }) });
  self.postMessage({ type: "done", output: out });
};
self.postMessage({ type: "ready" });
