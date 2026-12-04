/**
 * Runtime shim: patches timers, queueMicrotask, Promise and console on a global object and emits
 * trace events in the spec's shape. `install()` returns an `uninstall()` so the same code can run
 * in a Web Worker (never uninstalled; the worker is terminated) or in Node for tests.
 */
import type { Queue, TraceEvent, TraceType } from "@underhood/sim";

export const MAX_EVENTS = 5000;
export class LoopNeverFinished extends Error {
  constructor() {
    super("the loop never finished");
  }
}

export interface Tracer {
  events: TraceEvent[];
  logs: string[];
  emit(type: TraceType, queue: Queue, id: string, label: string, parentId?: string): void;
  overflowed: boolean;
  /** Original timer functions, for infrastructure that must not be traced (test timeouts, fake api). */
  raw: { setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout };
}

const fmt = (v: unknown): string => {
  if (typeof v === "string") return v;
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return String(v);
  }
};

/**
 * `timeScale` puts player timers on the mission clock (core.ts turns it on for Harbor code): with
 * 0.01, setTimeout(fn, 3000) waits 30 ms, as long as a "3000 ms" api request. Labels keep the
 * delay the player wrote. AbortSignal.timeout(ms) is scaled the same way while it's on.
 */
export function installTrace(g: any, opts: { onOverflow?: () => void; timeScale?: number } = {}): { tracer: Tracer; uninstall: () => void } {
  const start = (g.performance ?? performance).now();
  const scale = opts.timeScale ?? 1;
  const delay = (ms: unknown) => (scale === 1 ? ms : Math.max(0, Number(ms) || 0) * scale) as number;
  let seq = 0;
  let nextId = 0;
  const newId = (p: string) => `${p}${++nextId}`;
  // Browsers throw "Illegal invocation" when these run with any `this` but the global: bind them.
  const saved = { setTimeout: g.setTimeout, clearTimeout: g.clearTimeout, setInterval: g.setInterval, clearInterval: g.clearInterval, queueMicrotask: g.queueMicrotask };
  const orig = {
    setTimeout: g.setTimeout.bind(g),
    clearTimeout: g.clearTimeout.bind(g),
    setInterval: g.setInterval.bind(g),
    clearInterval: g.clearInterval.bind(g),
    queueMicrotask: g.queueMicrotask.bind(g),
    Promise: g.Promise,
    log: g.console?.log,
    error: g.console?.error,
    warn: g.console?.warn,
  };

  const tracer: Tracer = {
    events: [],
    logs: [],
    overflowed: false,
    raw: { setTimeout: orig.setTimeout, clearTimeout: orig.clearTimeout },
    emit(type, queue, id, label, parentId) {
      if (tracer.overflowed) return;
      if (tracer.events.length >= MAX_EVENTS) {
        tracer.overflowed = true;
        opts.onOverflow?.();
        return;
      }
      const ev: TraceEvent = { seq: ++seq, t: Math.round(((g.performance ?? performance).now() - start) * 100) / 100, type, queue, id, label };
      if (parentId) ev.parentId = parentId;
      tracer.events.push(ev);
    },
  };
  let current: string | undefined; // id of the task currently running (parent for new work)

  const wrapTask = (queue: Queue, id: string, label: string, fn: Function, args: unknown[] = []) => () => {
    const prev = current;
    current = id;
    tracer.emit("task.start", queue, id, label);
    try {
      return fn(...args);
    } catch (e) {
      tracer.emit("error", queue, id, (e as Error)?.message ?? String(e));
      throw e;
    } finally {
      tracer.emit("task.end", queue, id, label);
      current = prev;
    }
  };

  // Once the event cap is hit, new work is dropped so a runaway loop dies instead of starving the thread.
  g.setTimeout = (fn: Function, ms = 0, ...args: unknown[]) => {
    if (tracer.overflowed) return 0;
    const id = newId("t");
    const label = `setTimeout ${ms}ms`;
    tracer.emit("task.enqueue", "macro", id, label, current);
    return orig.setTimeout(wrapTask("macro", id, label, fn, args), delay(ms));
  };
  g.setInterval = (fn: Function, ms = 0, ...args: unknown[]) => {
    if (tracer.overflowed) return 0;
    const id = newId("i");
    const label = `setInterval ${ms}ms`;
    tracer.emit("task.enqueue", "macro", id, label, current);
    const h = orig.setInterval(() => (tracer.overflowed ? orig.clearInterval(h) : wrapTask("macro", id, label, fn, args)()), delay(ms));
    return h;
  };
  g.queueMicrotask = (fn: Function) => {
    if (tracer.overflowed) return;
    const id = newId("m");
    tracer.emit("task.enqueue", "micro", id, "queueMicrotask", current);
    orig.queueMicrotask(wrapTask("micro", id, "queueMicrotask", fn));
  };
  // The native AbortSignal.timeout runs on its own real-time timer; on the mission clock, build it
  // from a traced, scaled timer instead, with the same TimeoutError reason.
  const AbortSignalCtor = g.AbortSignal as { timeout?: (ms: number) => AbortSignal } | undefined;
  const savedSignalTimeout = AbortSignalCtor?.timeout;
  if (scale !== 1 && AbortSignalCtor && typeof g.AbortController === "function") {
    AbortSignalCtor.timeout = (ms: number) => {
      const c = new g.AbortController() as AbortController;
      const id = newId("t");
      const label = `AbortSignal.timeout ${ms}ms`;
      tracer.emit("task.enqueue", "macro", id, label, current);
      const reason = typeof g.DOMException === "function" ? new g.DOMException("The operation was aborted due to timeout", "TimeoutError") : Object.assign(new Error("signal timed out"), { name: "TimeoutError" });
      if (!tracer.overflowed) orig.setTimeout(wrapTask("macro", id, label, () => c.abort(reason)), delay(ms));
      return c.signal;
    };
  }

  // Promise subclass: creation, settlement and each reaction (a microtask) are traced.
  // SPEC-GAP: promises created implicitly by native async functions aren't instances of this class,
  // so `await` points inside async functions are traced through the promises they await, not wrapped
  // by a source transform yet.
  const Native = orig.Promise as PromiseConstructor;
  class TracedPromise<T> extends Native<T> {
    // Chained promises are plain natives, so one `new Promise` doesn't spawn a create event per `.then`.
    static get [Symbol.species]() {
      return Native;
    }
    constructor(executor: (res: (v: T | PromiseLike<T>) => void, rej: (r?: unknown) => void) => void) {
      const id = newId("p");
      let settled = false;
      super((res, rej) => {
        executor(
          (v) => {
            if (!settled) tracer.emit("promise.resolve", "micro", id, "resolve");
            settled = true;
            res(v);
          },
          (r) => {
            if (!settled) tracer.emit("promise.reject", "micro", id, (r as Error)?.message ?? String(r));
            settled = true;
            rej(r);
          },
        );
      });
      tracer.emit("promise.create", "micro", id, "new Promise", current);
      (this as any).__id = id;
    }
    then<A = T, B = never>(onF?: ((v: T) => A | PromiseLike<A>) | null, onR?: ((r: any) => B | PromiseLike<B>) | null): Promise<A | B> {
      const pid = (this as any).__id as string | undefined;
      const wrap = (fn: Function | null | undefined, label: string) => {
        if (typeof fn !== "function") return fn;
        const id = newId("r");
        tracer.emit("task.enqueue", "micro", id, label, pid);
        return (v: unknown) => (tracer.overflowed ? undefined : wrapTask("micro", id, label, fn, [v])());
      };
      return super.then(wrap(onF, "then") as any, wrap(onR, "catch") as any);
    }
  }
  g.Promise = TracedPromise;

  const log = (level: string) => (...args: unknown[]) => {
    const line = args.map(fmt).join(" ");
    tracer.logs.push(level === "log" ? line : `[${level}] ${line}`);
    tracer.emit("log", "stack", newId("l"), line, current);
  };
  if (g.console) {
    g.console.log = log("log");
    g.console.error = log("error");
    g.console.warn = log("warn");
  }

  const uninstall = () => {
    Object.assign(g, {
      ...saved,
      Promise: orig.Promise,
    });
    if (g.console) Object.assign(g.console, { log: orig.log, error: orig.error, warn: orig.warn });
    if (AbortSignalCtor && AbortSignalCtor.timeout !== savedSignalTimeout) AbortSignalCtor.timeout = savedSignalTimeout;
  };
  return { tracer, uninstall };
}
