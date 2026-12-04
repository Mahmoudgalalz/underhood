import { test } from "node:test";
import assert from "node:assert/strict";
import { execute } from "../src/core";

const T = (body: string) => ({ "x.test.ts": `import { describe, it, expect, vi } from "vitest";\n${body}` });

test("runs passing and failing tests and reports each", async () => {
  const out = await execute({
    files: { "m.ts": "export const add = (a: number, b: number): number => a + b;" },
    tests: T(`import { add } from "./m";
      describe("add", () => {
        it("adds", () => { expect(add(1, 2)).toBe(3); });
        it("is wrong", () => { expect(add(1, 2)).toEqual(4); });
        it("resolves", async () => { await expect(Promise.resolve([1])).resolves.toEqual([1]); });
        it("rejects", async () => { await expect(Promise.reject(new Error("boom x"))).rejects.toThrow("boom"); });
        it("throws", () => { expect(() => { throw new Error("nope"); }).toThrow("nope"); });
        it("mock", () => { const f = vi.fn(); f(); f(); expect(f).toHaveBeenCalledTimes(2); });
      });`),
  });
  assert.equal(out.error, undefined);
  assert.deepEqual(out.results.map((r) => r.status), ["pass", "fail", "pass", "pass", "pass", "pass"]);
  assert.match(out.results[1]!.error!, /to equal 4/);
});

test("traces sync, microtask and macrotask order", async () => {
  const out = await execute({
    files: {
      "main.ts": `export function main() {
        console.log("sync 1");
        setTimeout(() => console.log("timeout"), 0);
        Promise.resolve().then(() => console.log("micro"));
        queueMicrotask(() => console.log("qm"));
        console.log("sync 2");
      }`,
    },
    entry: "main.ts",
  });
  assert.deepEqual(out.logs, ["sync 1", "sync 2", "micro", "qm", "timeout"]);
  const types = new Set(out.events.map((e) => e.type));
  for (const t of ["task.enqueue", "task.start", "task.end", "log"]) assert.ok(types.has(t as any), t);
  assert.ok(out.events.some((e) => e.queue === "macro"));
  assert.ok(out.events.some((e) => e.queue === "micro"));
});

test("stops a runaway loop at the event cap", async () => {
  const out = await execute({ files: { "main.ts": `export function main() { const tick = () => queueMicrotask(tick); tick(); return new Promise(() => {}); }` }, entry: "main.ts" });
  assert.equal(out.loopNeverFinished, true);
  assert.equal(out.error, "the loop never finished");
  assert.equal(out.events.length, 5000);
});

test("the fake api runs on a scaled clock", async () => {
  const out = await execute({
    files: { "m.ts": `import { api } from "api"; export const go = () => api.ship("a");` },
    tests: T(`import { api } from "api"; import { go } from "./m";
      it("fast", async () => { api.reset(); const t = Date.now(); await go(); expect(Date.now() - t).toBeLessThan(200); expect(api.delivered).toEqual(["a"]); });`),
  });
  assert.equal(out.results[0]?.status, "pass", out.results[0]?.error);
});

test("restores globals after a run", async () => {
  const P = Promise, st = setTimeout;
  await execute({ files: { "m.ts": "export function main() {}" }, entry: "m.ts" });
  assert.equal(Promise, P);
  assert.equal(setTimeout, st);
});

test("the fake HTTP layer: statuses, scripted routes, request records and reset", async () => {
  const out = await execute({
    files: { "m.ts": `import { api } from "api"; export const get = (p: string, init?: any) => api.http("GET", p, init);` },
    tests: T(`import { api } from "api"; import { get } from "./m";
      it("resolves on 404 and 500, like fetch", async () => {
        api.reset();
        api.route("/boom", { status: 500, body: "<h1>down</h1>", headers: { "Content-Type": "text/html" } });
        const missing = await get("/nowhere");
        expect([missing.status, missing.ok, missing.statusText]).toEqual([404, false, "Not Found"]);
        const boom = await get("/boom");
        expect([boom.status, boom.ok, boom.headers.get("content-type")]).toEqual([500, false, "text/html"]);
        await expect(boom.json()).rejects.toThrow();
      });
      it("plays a scripted sequence, then repeats the last answer", async () => {
        api.reset();
        api.route("GET /tide", [{ status: 503 }, { status: 200, body: { level: 3 } }]);
        const seen = [];
        for (let i = 0; i < 3; i++) seen.push((await get("/tide")).status);
        expect(seen).toEqual([503, 200, 200]);
        expect(api.requests.map((r) => r.status)).toEqual([503, 200, 200]);
      });
      it("hands the request to a handler and records it", async () => {
        api.reset();
        api.route("POST /pay", (req) => ({ status: 201, body: { key: req.headers["idempotency-key"], amount: JSON.parse(req.body!).amount, page: req.query.page } }));
        const res = await api.http("post", "/pay?page=2", { body: JSON.stringify({ amount: 5 }), headers: { "Idempotency-Key": "k1" } });
        expect(await res.json()).toEqual({ key: "k1", amount: 5, page: "2" });
        expect(api.requests[0]).toEqual({ method: "POST", path: "/pay?page=2", query: { page: "2" }, headers: { "idempotency-key": "k1" }, body: '{"amount":5}', aborted: false, status: 201 });
      });
      it("204 has an empty body, and a body reads only once", async () => {
        api.reset();
        api.route("/empty", { status: 204, body: { ignored: true } });
        api.route("/text", { body: "hi" });
        const empty = await get("/empty");
        expect(await empty.text()).toBe("");
        const text = await get("/text");
        expect(await text.text()).toBe("hi");
        await expect(text.json()).rejects.toThrow("already been read");
      });
      it("a network error rejects with TypeError", async () => {
        api.reset();
        api.route("/gone", { networkError: true });
        await expect(get("/gone")).rejects.toThrow("Failed to fetch");
      });
      it("an AbortSignal cancels a hung request, on the mission clock", async () => {
        api.reset();
        api.route("/hang", { latency: Infinity });
        const c = new AbortController();
        const t = Date.now();
        setTimeout(() => c.abort(), 5000);
        const err = await get("/hang", { signal: c.signal }).catch((e) => e);
        expect(err.name).toBe("AbortError");
        expect(Date.now() - t).toBeLessThan(500);
        expect(api.requests[0].aborted).toBe(true);
      });
      it("AbortSignal.timeout runs on the mission clock too", async () => {
        api.reset();
        api.route("/slow", { latency: 30000 });
        const err = await get("/slow", { signal: AbortSignal.timeout(3000) }).catch((e) => e);
        expect(err.name).toBe("TimeoutError");
      });
      it("reset clears routes and records", async () => {
        api.reset();
        api.route("/x", { status: 200 });
        await get("/x");
        api.reset();
        expect(api.requests).toEqual([]);
        expect((await get("/x")).status).toBe(404);
      });`),
  });
  assert.equal(out.error, undefined);
  for (const r of out.results) assert.equal(r.status, "pass", `${r.name}: ${r.error}`);
  assert.equal(out.results.length, 8);
  // Each answer shows up in the trace as a macrotask, the way a network response arrives.
  assert.ok(out.events.some((e) => e.type === "task.start" && e.queue === "macro" && e.label === "GET /tide → 503"));
  assert.ok(out.events.some((e) => e.type === "task.start" && e.label === "GET /hang aborted"));
});

test("player timers stay on the real clock unless the run uses the HTTP layer", async () => {
  const files = { "m.ts": `export const wait = () => new Promise((r) => setTimeout(r, 300));` };
  const tests = T(`import { wait } from "./m"; it("waits", async () => { await wait(); });`);
  const t0 = Date.now();
  await execute({ files, tests });
  assert.ok(Date.now() - t0 >= 290, "real clock by default");
  const t1 = Date.now();
  const out = await execute({ files, tests, clock: "mission" });
  assert.equal(out.results[0]?.status, "pass");
  assert.ok(Date.now() - t1 < 290, "mission clock when asked");
  assert.ok(out.events.some((e) => e.label === "setTimeout 300ms"), "labels keep the delay the player wrote");
  assert.equal(AbortSignal.timeout(10).aborted, false, "AbortSignal.timeout restored");
});
