import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanSnippets, puzzles } from "@underhood/content/puzzles";
import {
  defaultWindow,
  isBetter,
  missionRunScore,
  parseConfig,
  phaseOf,
  pickReviewSet,
  scoreReview,
  scoreReviewItem,
  speedBonus,
  challengeInput,
} from "../lib/challenges";
import { unsubscribeToken, verifyUnsubscribeToken } from "../lib/unsubscribe";
import { runEmailBatch, runLimit, type BatchStore } from "../lib/email-batch";

// ---------------------------------------------------------------- config validation

test("review config: defaults fill in, bad values are named", () => {
  const ok = parseConfig("review", { seed: "wk49" });
  assert.ok(ok.ok);
  if (ok.ok && ok.value.kind === "review") assert.deepEqual(ok.value.config, { seed: "wk49", count: 8, cleanCount: 2, timeLimitSec: 300, maxAttempts: 2 });
  const noSeed = parseConfig("review", { count: 5 });
  assert.equal(noSeed.ok, false);
  const tooMany = parseConfig("review", { seed: "x", count: 20 });
  assert.equal(tooMany.ok, false);
  const allClean = parseConfig("review", { seed: "x", count: 4, cleanCount: 4 });
  assert.equal(allClean.ok, false);
  if (!allClean.ok) assert.match(allClean.error, /cleanCount/);
});

test("mission and speedrun configs need a real mission", () => {
  assert.equal(parseConfig("mission", { missionId: "m2-forgotten-await" }).ok, true);
  assert.equal(parseConfig("mission", { missionId: "nope" }).ok, false);
  assert.equal(parseConfig("mission", {}).ok, false);
  const sr = parseConfig("speedrun", { missionId: "m2-forgotten-await" });
  assert.ok(sr.ok && sr.value.kind === "speedrun" && sr.value.config.parMinutes === 15);
  assert.equal(parseConfig("speedrun", { missionId: "m2-forgotten-await", parMinutes: 0 }).ok, false);
});

test("challenge input: slug shape and window order", () => {
  const base = { slug: "async-week", title: "Async week", summary: "Ten diffs", kind: "review", config: {}, startsAt: 1000, endsAt: 2000 };
  assert.equal(challengeInput.safeParse(base).success, true);
  assert.equal(challengeInput.safeParse({ ...base, slug: "Bad Slug" }).success, false);
  assert.equal(challengeInput.safeParse({ ...base, slug: "-x-" }).success, false);
  assert.equal(challengeInput.safeParse({ ...base, endsAt: 1000 }).success, false);
});

// ---------------------------------------------------------------- window

test("default window: next Monday 00:00 UTC to Sunday 23:59 UTC", () => {
  // Friday 4 December 2026, 17:00 UTC
  const w = defaultWindow(new Date(Date.UTC(2026, 11, 4, 17)));
  assert.equal(new Date(w.startsAt).toISOString(), "2026-12-07T00:00:00.000Z");
  assert.equal(new Date(w.endsAt).toISOString(), "2026-12-13T23:59:00.000Z");
  // On a Monday it's the following Monday.
  const m = defaultWindow(new Date(Date.UTC(2026, 11, 7, 9)));
  assert.equal(new Date(m.startsAt).toISOString(), "2026-12-14T00:00:00.000Z");
  assert.equal(phaseOf(w, w.startsAt - 1), "upcoming");
  assert.equal(phaseOf(w, w.startsAt), "live");
  assert.equal(phaseOf(w, w.endsAt + 1), "ended");
});

// ---------------------------------------------------------------- review sets and scoring

test("review set: same seed same set, right mix, no base twice", () => {
  const a = pickReviewSet("wk49", 8, 2, puzzles, cleanSnippets);
  const b = pickReviewSet("wk49", 8, 2, puzzles, cleanSnippets);
  assert.deepEqual(a, b);
  assert.equal(a.length, 8);
  assert.equal(a.filter((p) => p.kind === "clean").length, 2);
  const bases = a.map((p) => (p.kind === "flawed" ? puzzles[p.index]!.base : cleanSnippets[p.index]!.base));
  assert.equal(new Set(bases).size, bases.length);
  assert.notDeepEqual(pickReviewSet("wk50", 8, 2, puzzles, cleanSnippets), a);
});

test("review scoring: clean approve 2, flawed line 1 + category 1", () => {
  const flaw = { lines: [4, 5], category: "missing-await" as const };
  assert.equal(scoreReviewItem(null, { verdict: "approve" }).points, 2);
  assert.equal(scoreReviewItem(null, { verdict: "reject", line: 3 }).points, 0);
  assert.equal(scoreReviewItem(flaw, { verdict: "approve" }).points, 0);
  assert.equal(scoreReviewItem(flaw, { verdict: "reject", line: 5, category: "missing-await" }).points, 2);
  assert.deepEqual(scoreReviewItem(flaw, { verdict: "reject", line: 5, category: "race-condition" }), { points: 1, lineRight: true, categoryRight: false, verdictRight: true });
  assert.equal(scoreReviewItem(flaw, { verdict: "reject", line: 9, category: "missing-await" }).points, 1);
  assert.equal(scoreReviewItem(flaw, null).points, 0);
  const all = scoreReview([null, flaw, flaw], [{ verdict: "approve" }, { verdict: "reject", line: 4, category: "missing-await" }]);
  assert.equal(all.score, 4);
  assert.equal(all.max, 6);
});

test("ties go to the faster run", () => {
  assert.equal(isBetter({ score: 10, timeMs: 5000 }, null), true);
  assert.equal(isBetter({ score: 10, timeMs: 5000 }, { score: 0, timeMs: null }), true);
  assert.equal(isBetter({ score: 11, timeMs: 9000 }, { score: 10, timeMs: 5000 }), true);
  assert.equal(isBetter({ score: 10, timeMs: 4000 }, { score: 10, timeMs: 5000 }), true);
  assert.equal(isBetter({ score: 10, timeMs: 6000 }, { score: 10, timeMs: 5000 }), false);
  assert.equal(isBetter({ score: 9, timeMs: 1000 }, { score: 10, timeMs: 5000 }), false);
});

test("mission and speedrun runs count inside the window only", () => {
  const win = { startsAt: 1_000_000, endsAt: 2_000_000 };
  const mission = { kind: "mission" as const, config: { missionId: "m2-forgotten-await" }, ...win };
  const run = { missionId: "m2-forgotten-await", createdAt: 1_100_000, completedAt: 1_400_000, totalScore: 820, status: "failed" };
  assert.deepEqual(missionRunScore(mission, run), { score: 820, timeMs: 300_000 });
  assert.equal(missionRunScore(mission, { ...run, missionId: "m3-all-or-nothing" }), null);
  assert.equal(missionRunScore(mission, { ...run, createdAt: 900_000 }), null);
  assert.equal(missionRunScore(mission, { ...run, completedAt: 2_100_000 }), null);

  const speed = { kind: "speedrun" as const, config: { missionId: "m2-forgotten-await", parMinutes: 10 }, ...win };
  assert.equal(missionRunScore(speed, run), null, "a failed run doesn't count in a speedrun");
  // 5 minutes against a 10-minute par: bonus 75.
  assert.deepEqual(missionRunScore(speed, { ...run, status: "passed" }), { score: 895, timeMs: 300_000 });
  assert.equal(speedBonus(0, 600_000), 100);
  assert.equal(speedBonus(600_000, 600_000), 50);
  assert.equal(speedBonus(1_200_000, 600_000), 0);
  assert.equal(speedBonus(5_000_000, 600_000), 0);
});

// ---------------------------------------------------------------- unsubscribe token

test("unsubscribe token: verifies for its user only, needs the secret", async () => {
  const t = await unsubscribeToken("s3cret", "user-1");
  assert.match(t, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await unsubscribeToken("s3cret", "user-1"), t, "deterministic");
  assert.equal(await verifyUnsubscribeToken("s3cret", "user-1", t), true);
  assert.equal(await verifyUnsubscribeToken("s3cret", "user-2", t), false);
  assert.equal(await verifyUnsubscribeToken("other", "user-1", t), false);
  assert.equal(await verifyUnsubscribeToken("s3cret", "user-1", t.slice(0, -1) + (t.endsWith("A") ? "B" : "A")), false);
  assert.equal(await verifyUnsubscribeToken("s3cret", "user-1", ""), false);
  assert.equal(await verifyUnsubscribeToken("s3cret", "user-1", t, "other-purpose"), false);
  await assert.rejects(() => unsubscribeToken("", "user-1"));
});

// ---------------------------------------------------------------- email batching

/** An in-memory email_sends table with the same claim semantics (insert or ignore). */
function fakeStore(users: string[], opts: { failSend?: boolean } = {}) {
  const sends = new Map<string, "sent" | "failed">();
  const delivered: string[] = [];
  const store: BatchStore<{ userId: string; email: string }> = {
    async pending(limit) {
      return users.filter((u) => !sends.has(u)).slice(0, limit).map((u) => ({ userId: u, email: `${u}@x.test` }));
    },
    async claim(ids) {
      const got = ids.filter((id) => !sends.has(id));
      for (const id of got) sends.set(id, "sent");
      return got;
    },
    async send(rs) {
      if (opts.failSend) throw new Error("resend 500");
      delivered.push(...rs.map((r) => r.userId));
    },
    async markFailed(ids) {
      for (const id of ids) sends.set(id, "failed");
    },
  };
  return { store, sends, delivered };
}

test("email batch: capped per run, resumes, never sends twice", async () => {
  const users = Array.from({ length: 95 }, (_, i) => `u${i}`);
  const { store, delivered, sends } = fakeStore(users);
  const r1 = await runEmailBatch(store, 40);
  assert.deepEqual([r1.sent, r1.failed], [40, 0]);
  const r2 = await runEmailBatch(store, 40);
  const r3 = await runEmailBatch(store, 40);
  assert.equal(r2.sent, 40);
  assert.equal(r3.sent, 15);
  const r4 = await runEmailBatch(store, 40);
  assert.equal(r4.candidates, 0);
  assert.equal(delivered.length, 95);
  assert.equal(new Set(delivered).size, 95, "nobody twice");
  assert.equal([...sends.values()].every((s) => s === "sent"), true);
});

test("email batch: two runs racing split the recipients", async () => {
  const { store, delivered } = fakeStore(["a", "b", "c"]);
  // Both runs read the same pending list before either claims.
  const slowPending = { ...store, pending: async (n: number) => (await store.pending(n)).slice() };
  const pendingA = await slowPending.pending(10);
  const pendingB = await slowPending.pending(10);
  const runWith = (p: typeof pendingA) => runEmailBatch({ ...store, pending: async () => p }, 10);
  const [x, y] = await Promise.all([runWith(pendingA), runWith(pendingB)]);
  assert.equal(x.sent + y.sent, 3);
  assert.deepEqual([...delivered].sort(), ["a", "b", "c"]);
});

test("email batch: a failed send is marked failed and not retried", async () => {
  const { store, sends } = fakeStore(["a", "b"], { failSend: true });
  const r = await runEmailBatch(store, 40);
  assert.deepEqual([r.sent, r.failed], [0, 2]);
  assert.equal(sends.get("a"), "failed");
  assert.equal((await runEmailBatch(store, 40)).candidates, 0);
});

test("email batch: per-run and per-day limits", () => {
  assert.equal(runLimit(40, 40, 0), 40);
  assert.equal(runLimit(40, 40, 25), 15);
  assert.equal(runLimit(40, 40, 40), 0);
  assert.equal(runLimit(40, 40, 70), 0);
  assert.equal(runLimit(10, 40, 0), 10);
});
