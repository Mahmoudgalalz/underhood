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
