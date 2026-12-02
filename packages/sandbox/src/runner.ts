/**
 * A small Vitest-compatible test runner: describe, it/test, expect (toBe, toEqual, toThrow,
 * resolves, rejects, toHaveBeenCalledTimes, and a few more), vi.fn. Results are reported per test.
 */
export interface TestResult {
  name: string;
  status: "pass" | "fail";
  error?: string;
  durationMs: number;
}

// Captured before the trace shim replaces the global, so runner plumbing never shows up in traces.
const NativePromise = Promise;
type Fn = () => unknown | Promise<unknown>;

export class AssertionError extends Error {}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object), kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepEqual((a as any)[k], (b as any)[k]));
}
const show = (v: unknown) => {
  if (typeof v === "function") return "[Function]";
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
};

const MOCK = Symbol("mock");
export const vi = {
  fn<A extends unknown[], R>(impl?: (...a: A) => R) {
    const calls: A[] = [];
    const f = function (this: unknown, ...args: A) {
      calls.push(args);
      return impl?.apply(this, args);
    } as ((...a: A) => R) & { mock: { calls: A[] }; [MOCK]: true; mockImplementation(i: (...a: A) => R): typeof f };
    f.mock = { calls };
    f[MOCK] = true;
    f.mockImplementation = (i) => ((impl = i), f);
    return f;
  },
};

function matchers(actual: unknown, negate: boolean) {
  const check = (ok: boolean, msg: string) => {
    if (ok === negate) throw new AssertionError(negate ? `expected not: ${msg}` : msg);
  };
  return {
    toBe: (exp: unknown) => check(Object.is(actual, exp), `expected ${show(actual)} to be ${show(exp)}`),
    toEqual: (exp: unknown) => check(deepEqual(actual, exp), `expected ${show(actual)} to equal ${show(exp)}`),
    toStrictEqual: (exp: unknown) => check(deepEqual(actual, exp), `expected ${show(actual)} to equal ${show(exp)}`),
    toBeTruthy: () => check(!!actual, `expected ${show(actual)} to be truthy`),
    toBeFalsy: () => check(!actual, `expected ${show(actual)} to be falsy`),
    toBeUndefined: () => check(actual === undefined, `expected ${show(actual)} to be undefined`),
    toBeGreaterThan: (n: number) => check((actual as number) > n, `expected ${show(actual)} to be greater than ${n}`),
    toBeLessThan: (n: number) => check((actual as number) < n, `expected ${show(actual)} to be less than ${n}`),
    toBeGreaterThanOrEqual: (n: number) => check((actual as number) >= n, `expected ${show(actual)} to be >= ${n}`),
    toBeLessThanOrEqual: (n: number) => check((actual as number) <= n, `expected ${show(actual)} to be <= ${n}`),
    toContain: (item: unknown) =>
      check(Array.isArray(actual) || typeof actual === "string" ? (actual as any).includes(item) : false, `expected ${show(actual)} to contain ${show(item)}`),
    toHaveLength: (n: number) => check((actual as any)?.length === n, `expected length ${(actual as any)?.length} to be ${n}`),
    toBeInstanceOf: (c: Function) => check(actual instanceof c, `expected value to be an instance of ${c.name}`),
    toHaveBeenCalledTimes: (n: number) => {
      const calls = (actual as any)?.mock?.calls;
      if (!calls) throw new AssertionError("expected a vi.fn() mock");
      check(calls.length === n, `expected ${n} call(s), got ${calls.length}`);
    },
    toHaveBeenCalled: () => check(((actual as any)?.mock?.calls?.length ?? 0) > 0, "expected the mock to have been called"),
    toThrow: (expected?: string | RegExp) => {
      let threw = false, err: unknown;
      try {
        (actual as Function)();
      } catch (e) {
        threw = true;
        err = e;
      }
      checkThrown(threw, err, expected, check);
    },
  };
}
function checkThrown(threw: boolean, err: unknown, expected: string | RegExp | undefined, check: (ok: boolean, m: string) => void) {
  if (!threw || expected === undefined) return check(threw, "expected a throw");
  const msg = (err as Error)?.message ?? String(err);
  const ok = typeof expected === "string" ? msg.includes(expected) : expected.test(msg);
  check(ok, `expected error matching ${show(String(expected))}, got ${show(msg)}`);
}

export function expect(actual: unknown) {
  const base = matchers(actual, false);
  const asyncMatchers = (mode: "resolves" | "rejects", negate: boolean) =>
    new Proxy({} as Record<string, (...a: unknown[]) => Promise<void>>, {
      get: (_t, key: string) => async (...args: unknown[]) => {
        let value: unknown, threw = false;
        try {
          value = await (actual as Promise<unknown>);
        } catch (e) {
          threw = true;
          value = e;
        }
        if (mode === "resolves" && threw) throw new AssertionError(`expected promise to resolve, it rejected: ${(value as Error)?.message ?? value}`);
        if (mode === "rejects" && !threw) throw new AssertionError(`expected promise to reject, it resolved with ${show(value)}`);
        if (mode === "rejects" && key === "toThrow") {
          const check = (ok: boolean, m: string) => {
            if (ok === negate) throw new AssertionError(m);
          };
          return checkThrown(true, value, args[0] as string | RegExp | undefined, check);
        }
        (matchers(value, negate) as any)[key](...args);
      },
    });
  return Object.assign(base, {
    not: matchers(actual, true),
    resolves: Object.assign(asyncMatchers("resolves", false), { not: asyncMatchers("resolves", true) }),
    rejects: Object.assign(asyncMatchers("rejects", false), { not: asyncMatchers("rejects", true) }),
  });
}

export function createRunner(opts: { setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout; testTimeoutMs?: number; onResult?: (r: TestResult) => void }) {
  const tests: { name: string; fn: Fn }[] = [];
  const prefix: string[] = [];
  const beforeEachFns: Fn[] = [];
  const api = {
    describe(name: string, fn: () => void) {
      prefix.push(name);
      try {
        fn();
      } finally {
        prefix.pop();
      }
    },
    it(name: string, fn: Fn) {
      tests.push({ name, fn });
    },
    beforeEach(fn: Fn) {
      beforeEachFns.push(fn);
    },
    expect,
    vi,
  };
  (api as any).test = api.it;

  async function run(): Promise<TestResult[]> {
    const results: TestResult[] = [];
    for (const t of tests) {
      const t0 = performance.now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await NativePromise.race([
          (async () => {
            for (const b of beforeEachFns) await b();
            await t.fn();
          })(),
          new NativePromise((_, rej) => {
            timer = opts.setTimeout(() => rej(new AssertionError(`timed out after ${opts.testTimeoutMs ?? 2000} ms`)), opts.testTimeoutMs ?? 2000);
          }),
        ]);
        results.push({ name: t.name, status: "pass", durationMs: Math.round(performance.now() - t0) });
      } catch (e) {
        results.push({ name: t.name, status: "fail", error: (e as Error)?.message ?? String(e), durationMs: Math.round(performance.now() - t0) });
      } finally {
        if (timer) opts.clearTimeout(timer);
      }
      opts.onResult?.(results.at(-1)!);
    }
    return results;
  }
  return { api, run };
}
