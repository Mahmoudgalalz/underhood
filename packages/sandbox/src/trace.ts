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

export function installTrace(g: any, opts: { onOverflow?: () => void } = {}): { tracer: Tracer; uninstall: () => void } {
  const start = (g.performance ?? performance).now();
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
    return orig.setTimeout(wrapTask("macro", id, label, fn, args), ms);
  };
  g.setInterval = (fn: Function, ms = 0, ...args: unknown[]) => {
    if (tracer.overflowed) return 0;
    const id = newId("i");
    const label = `setInterval ${ms}ms`;
    tracer.emit("task.enqueue", "macro", id, label, current);
    const h = orig.setInterval(() => (tracer.overflowed ? orig.clearInterval(h) : wrapTask("macro", id, label, fn, args)()), ms);
    return h;
  };
  g.queueMicrotask = (fn: Function) => {
    if (tracer.overflowed) return;
    const id = newId("m");
    tracer.emit("task.enqueue", "micro", id, "queueMicrotask", current);
    orig.queueMicrotask(wrapTask("micro", id, "queueMicrotask", fn));
  };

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
  };
  return { tracer, uninstall };
}
