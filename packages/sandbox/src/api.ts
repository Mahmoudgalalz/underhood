/**
 * The fake `api` module player code imports. Runs on a scaled clock (x0.01): a "2 s" request
 * takes 20 ms, so missions stay fast while timing order is preserved.
 * A fresh instance is created for every run; `reset()` restores methods tests may have replaced.
 */
export const TIME_SCALE = 0.01;

export function createApi(timers: { setTimeout: typeof setTimeout }) {
  const sleep = (ms: number) => new Promise<void>((r) => timers.setTimeout(r, Math.max(0, ms * TIME_SCALE)));
  const state = {
    latency: new Map<string, number>(),
    defaultLatency: 2000,
    failing: new Set<string>(),
    balances: new Map<string, number>(),
  };
  const latencyOf = (key: string) => state.latency.get(key) ?? state.defaultLatency;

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
  };

  const api = {
    ...methods,
    delivered: [] as string[],
    calls: [] as { fn: string; args: unknown[] }[],
    inFlight: 0,
    maxInFlight: 0,
    sleep,
    reset() {
      Object.assign(api, methods);
      api.delivered = [];
      api.calls = [];
      api.inFlight = 0;
      api.maxInFlight = 0;
      state.latency.clear();
      state.defaultLatency = 2000;
      state.failing.clear();
      state.balances.clear();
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
  };
  return api;
}
export type FakeApi = ReturnType<typeof createApi>;
