/**
 * The fake `api` module player code imports. Runs on a scaled clock (x0.01): a "2 s" request
 * takes 20 ms, so missions stay fast while timing order is preserved.
 * A fresh instance is created for every run; `reset()` restores methods tests may have replaced.
 *
 * The Harbor's fake HTTP layer lives here too: `api.http(method, path, init)` resolves with a small
 * Response-like object, like fetch, and rejects only on a network error or an abort. Tests script
 * the server with `api.route(...)` and read what was sent from `api.requests`.
 */
export const TIME_SCALE = 0.01;
/** setTimeout's ceiling (about 24.8 days). A longer scaled delay counts as "never answers". */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** What a scripted route answers. Omitted fields default to 200, no body, the default latency. */
export interface RouteResponse {
  status?: number;
  /** A string is sent as is; anything else is sent as JSON (content-type application/json). */
  body?: unknown;
  headers?: Record<string, string>;
  /** Mission-clock ms before the answer arrives. Infinity: it never arrives (abort it, or wait forever). */
  latency?: number;
  /** The connection drops: the request rejects with TypeError("Failed to fetch"), as fetch does. */
  networkError?: boolean;
}
/** What a route handler sees. Header names are lower-case. */
export interface HttpRequest {
  method: string;
  path: string;
  /** The query string parameters of `path`. */
  query: Record<string, string>;
  headers: Record<string, string>;
  body?: string;
}
/** One entry in `api.requests`: a request as it was sent, and how it ended. */
export interface HttpRecord extends HttpRequest {
  /** The status that came back, once it has. */
  status?: number;
  /** True if the caller's AbortSignal cancelled it before the answer arrived. */
  aborted: boolean;
}
export type RouteHandler = (req: HttpRequest) => RouteResponse | Promise<RouteResponse>;
export type RouteAnswer = RouteHandler | RouteResponse | RouteResponse[];
/** fetch-style options. Anything else (a `timeout`, say) is ignored, as fetch ignores it. */
export interface HttpInit {
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal | null;
  [other: string]: unknown;
}

const STATUS_TEXT: Record<number, string> = {
  200: "OK", 201: "Created", 202: "Accepted", 204: "No Content", 301: "Moved Permanently", 302: "Found", 304: "Not Modified",
  400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 409: "Conflict", 422: "Unprocessable Content",
  429: "Too Many Requests", 500: "Internal Server Error", 502: "Bad Gateway", 503: "Service Unavailable", 504: "Gateway Timeout",
};

/** Case-insensitive, read-only header lookup, like fetch's Headers. */
export class FakeHeaders {
  private readonly map = new Map<string, string>();
  constructor(init: Record<string, string> = {}) {
    for (const [k, v] of Object.entries(init)) this.map.set(k.toLowerCase(), String(v));
  }
  get(name: string): string | null {
    return this.map.get(name.toLowerCase()) ?? null;
  }
  has(name: string): boolean {
    return this.map.has(name.toLowerCase());
  }
  forEach(fn: (value: string, name: string) => void): void {
    this.map.forEach((v, k) => fn(v, k));
  }
}

/** The part of fetch's Response the missions use. As in fetch, the body can be read only once. */
export class FakeResponse {
  readonly ok: boolean;
  readonly statusText: string;
  readonly headers: FakeHeaders;
  bodyUsed = false;
  constructor(
    readonly status: number,
    private readonly raw: string,
    headers: Record<string, string>,
    readonly url: string,
  ) {
    this.ok = status >= 200 && status <= 299;
    this.statusText = STATUS_TEXT[status] ?? "";
    this.headers = new FakeHeaders(headers);
  }
  private consume(): string {
    if (this.bodyUsed) throw new TypeError("Body is unusable: Body has already been read");
    this.bodyUsed = true;
    return this.raw;
  }
  async text(): Promise<string> {
    return this.consume();
  }
  /** Rejects with a SyntaxError on an empty or non-JSON body (a 204, an HTML error page), as fetch does. */
  async json(): Promise<any> {
    return JSON.parse(this.consume());
  }
}

const lowerKeys = (h: Record<string, string> | undefined) => Object.fromEntries(Object.entries(h ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
const parseQuery = (qs: string) =>
  Object.fromEntries(
    qs
      .split("&")
      .filter(Boolean)
      .map((kv) => {
        const [k = "", v = ""] = kv.split("=");
        return [decodeURIComponent(k), decodeURIComponent(v)];
      }),
  );
/** fetch rejects with the signal's reason: an AbortError by default, a TimeoutError for AbortSignal.timeout. */
function abortReason(signal: AbortSignal): unknown {
  if (signal.reason !== undefined) return signal.reason;
  const D = (globalThis as { DOMException?: typeof DOMException }).DOMException;
  return D ? new D("This operation was aborted", "AbortError") : Object.assign(new Error("This operation was aborted"), { name: "AbortError" });
}
const serverError = (e: unknown): RouteResponse => ({ status: 500, body: { error: String((e as Error)?.message ?? e) } });

export function createApi(
  timers: { setTimeout: typeof setTimeout; clearTimeout?: typeof clearTimeout },
  /** Optional trace hook: each HTTP answer shows up as a macrotask, the way a network response arrives. */
  trace?: { emit(type: "task.enqueue" | "task.start" | "task.end", queue: "macro", id: string, label: string): void },
) {
  const sleep = (ms: number) => new Promise<void>((r) => timers.setTimeout(r, Math.max(0, ms * TIME_SCALE)));
  const state = {
    latency: new Map<string, number>(),
    defaultLatency: 2000,
    failing: new Set<string>(),
    balances: new Map<string, number>(),
    routes: new Map<string, RouteAnswer>(),
    httpSeq: 0,
  };
  const latencyOf = (key: string) => state.latency.get(key) ?? state.defaultLatency;

  /** Find the answer for a request: "METHOD /path?query", "/path?query", "METHOD /path", then "/path". */
  function serve(req: HttpRequest): RouteResponse | Promise<RouteResponse> {
    const pathname = req.path.split("?")[0]!;
    const key = [`${req.method} ${req.path}`, req.path, `${req.method} ${pathname}`, pathname].find((k) => state.routes.has(k));
    if (key === undefined) return { status: 404, body: { error: "not found" } };
    const route = state.routes.get(key)!;
    if (typeof route === "function") {
      try {
        return route({ ...req, headers: { ...req.headers }, query: { ...req.query } });
      } catch (e) {
        return serverError(e);
      }
    }
    if (Array.isArray(route)) return (route.length > 1 ? route.shift() : route[0]) ?? {};
    return route;
  }

  const methods = {
    /** Mission 0: profile request. */
    async fetchProfile(id: string) {
      await sleep(latencyOf(id));
      if (state.failing.has(id)) throw new Error(`profile failed: ${id}`);
      api.calls.push({ fn: "fetchProfile", args: [id] });
      return { id, name: `Engineer ${id}` };
    },
    /** Mission 2: ship one package. */
    async ship(id: string) {
      api.calls.push({ fn: "ship", args: [id] });
      await sleep(latencyOf(id));
      if (state.failing.has(id)) throw new Error(`delivery failed: ${id}`);
      api.delivered.push(id);
      return id;
    },
    /** Generic request used by dashboard / retry / concurrency missions. */
    async request(key: string) {
      api.calls.push({ fn: "request", args: [key] });
      api.inFlight++;
      api.maxInFlight = Math.max(api.maxInFlight, api.inFlight);
      try {
        await sleep(latencyOf(key));
        if (state.failing.has(key)) throw new Error(`request failed: ${key}`);
        return { key, ok: true };
      } finally {
        api.inFlight--;
      }
    },
    /** Mission 6: balance read / write. */
    async getBalance(account: string) {
      await sleep(latencyOf(`get:${account}`));
      return state.balances.get(account) ?? 0;
    },
    async setBalance(account: string, value: number) {
      await sleep(latencyOf(`set:${account}`));
      state.balances.set(account, value);
    },
    /**
     * The Harbor: a fetch-like request. Resolves with a FakeResponse for every status the server
     * sends, 404 and 500 included; rejects only on a network error or when `init.signal` aborts.
     * Latency: the route's `latency`, else setLatency({ "/path": ms }), else the default 2000 ms.
     */
    http(method: string, path: string, init: HttpInit = {}): Promise<FakeResponse> {
      const verb = method.toUpperCase();
      const pathname = path.split("?")[0]!;
      const rec: HttpRecord = { method: verb, path, query: parseQuery(path.split("?")[1] ?? ""), headers: lowerKeys(init.headers), aborted: false };
      if (init.body !== undefined && init.body !== null) rec.body = String(init.body);
      api.requests.push(rec);
      const signal = init.signal ?? undefined;
      const id = `h${++state.httpSeq}`;
      const label = `${verb} ${path}`;
      const task = (text: string, fn: () => void) => {
        trace?.emit("task.start", "macro", id, text);
        try {
          fn();
        } finally {
          trace?.emit("task.end", "macro", id, text);
        }
      };
      return new Promise<FakeResponse>((resolve, reject) => {
        if (signal?.aborted) {
          rec.aborted = true;
          return reject(abortReason(signal));
        }
        trace?.emit("task.enqueue", "macro", id, label);
        api.inFlight++;
        api.maxInFlight = Math.max(api.maxInFlight, api.inFlight);
        let done = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const finish = () => {
          done = true;
          api.inFlight--;
          signal?.removeEventListener("abort", onAbort);
          if (timer !== undefined) timers.clearTimeout?.(timer);
        };
        const onAbort = () => {
          if (done) return;
          finish();
          rec.aborted = true;
          task(`${label} aborted`, () => reject(abortReason(signal!)));
        };
        signal?.addEventListener("abort", onAbort);
        const reply = (r: RouteResponse) => {
          if (done) return;
          const ms = (r.latency ?? latencyOf(pathname)) * TIME_SCALE;
          if (!(ms <= MAX_TIMER_MS)) return; // never answers
          timer = timers.setTimeout(() => {
            if (done) return;
            finish();
            if (r.networkError) return task(`${label} failed`, () => reject(new TypeError("Failed to fetch")));
            const status = r.status ?? 200;
            const headers = lowerKeys(r.headers);
            let raw = "";
            if (r.body !== undefined && status !== 204 && status !== 304) {
              raw = typeof r.body === "string" ? r.body : JSON.stringify(r.body);
              headers["content-type"] ??= typeof r.body === "string" ? "text/plain; charset=utf-8" : "application/json";
            }
            rec.status = status;
            task(`${label} → ${status}`, () => resolve(new FakeResponse(status, raw, headers, path)));
          }, Math.max(0, ms));
        };
        // The server sees the request as soon as it is sent (a handler's side effects happen even
        // if the caller gives up); only the answer takes time.
        const answer = serve({ method: verb, path, query: rec.query, headers: rec.headers, body: rec.body });
        // A thenable check, not instanceof: the trace shim swaps the global Promise during a run.
        if (typeof (answer as PromiseLike<RouteResponse>).then === "function") (answer as PromiseLike<RouteResponse>).then(reply, (e) => reply(serverError(e)));
        else reply(answer as RouteResponse);
      });
    },
  };

  const api = {
    ...methods,
    delivered: [] as string[],
    calls: [] as { fn: string; args: unknown[] }[],
    inFlight: 0,
    maxInFlight: 0,
    /** Every request sent through api.http since the last reset, in the order they were sent. */
    requests: [] as HttpRecord[],
    sleep,
    reset() {
      Object.assign(api, methods);
      api.delivered = [];
      api.calls = [];
      api.inFlight = 0;
      api.maxInFlight = 0;
      api.requests = [];
      state.latency.clear();
      state.defaultLatency = 2000;
      state.failing.clear();
      state.balances.clear();
      state.routes.clear();
    },
    setLatency(map: number | Record<string, number>) {
      if (typeof map === "number") state.defaultLatency = map;
      else for (const [k, v] of Object.entries(map)) state.latency.set(k, v);
    },
    failOn(...keys: string[]) {
      keys.forEach((k) => state.failing.add(k));
    },
    setBalance_: (account: string, value: number) => state.balances.set(account, value),
    balanceOf: (account: string) => state.balances.get(account) ?? 0,
    /**
     * Script the fake server. `key` is "/path", "/path?query" or "METHOD /path". The answer is a
     * handler (called as soon as the request arrives), one fixed response, or a list played in
     * order (503, then 503, then 200) whose last entry repeats. Unrouted paths answer 404.
     */
    route(key: string, answer: RouteAnswer) {
      const [a = "", b] = key.trim().split(/\s+/);
      state.routes.set(b === undefined ? a : `${a.toUpperCase()} ${b}`, Array.isArray(answer) ? [...answer] : answer);
    },
  };
  return api;
}
export type FakeApi = ReturnType<typeof createApi>;
