import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateBadges, longestDailyStreak, rankGates, type BadgeState } from "../lib/badge-rules";
import { missionContent } from "@underhood/content/server";

// The Loop, plus the first shift (now the start of The Core), which the badges count from.
const loop = missionContent.filter((m) => m.district === "loop" || m.sortOrder === 0 || m.type === "hunt");
let at = 1;
const att = (missionId: string, o: Partial<BadgeState["attempts"][number]> = {}): BadgeState["attempts"][number] => ({
  id: `a${at}`, missionId, status: "mastered", verdict: null, variantId: null, rejectCategory: null, briefScore: 80, energyUsed: 30, breakdown: null, verify: null, source: "api", completedAt: at++ * 1000, ...o,
});
const base = (): BadgeState => ({ user: { xp: 0, rank: "intern", handle: "x" }, attempts: [], consequences: [], licenses: [], owned: new Set(), daily: [], gauntlet: [], drillStreak: 0, certificates: [] });

test("a new player has nothing", () => {
  assert.deepEqual(evaluateBadges(base()).earned, []);
});

test("rules", () => {
// Perfect loop run: correct verdicts everywhere
const s = base();
s.user.xp = 1300;
for (const m of loop) {
  const clean = m.patchVariants.find((v) => v.flaws.length === 0);
  const flawed = m.patchVariants.find((v) => v.flaws.length > 0);
  if (!m.patchVariants.length) s.attempts.push(att(m.id, { energyUsed: 0 }));
  else if (m.type === "hunt") s.attempts.push(att(m.id, { variantId: flawed!.id, verdict: "reject", rejectCategory: "wrong-api", verify: flawed!.claims.map((c) => ({ id: c.id, real: c.real })) }));
  else s.attempts.push(att(m.id, { variantId: (clean ?? flawed)!.id, verdict: clean ? "approve" : "reject" }));
}
s.licenses = ["event-loop-order", "promise-combinators", "bounded-concurrency"];
s.consequences = [{ status: "traced", resolvedAt: 5 }];
const r = evaluateBadges(s);
const ids = r.earned.map((e) => e.id);
for (const want of ["first-shift", "first-trace", "licensed", "clean-sweep", "full-license-loop", "zero-incidents", "lean-ops", "fake-api-hunter", "clear-brief"]) assert.ok(ids.includes(want), want);
assert.equal(r.rank, "builder");

// A flawed approval rules out Zero Incidents; energy rules out Lean Ops
const s2 = base();
s2.attempts = s.attempts.map((a) => ({ ...a, energyUsed: 80 }));
const m2 = loop.find((m) => m.district === "loop" && m.patchVariants.some((v) => v.flaws.length))!;
s2.attempts.push(att(m2.id, { status: "failed", variantId: m2.patchVariants.find((v) => v.flaws.length)!.id, verdict: "approve" }));
const ids2 = evaluateBadges(s2).earned.map((e) => e.id);
assert.ok(!ids2.includes("zero-incidents") && !ids2.includes("lean-ops"));

// Guest-only attempts don't count for distinction
const s3 = base();
s3.attempts = s.attempts.map((a) => ({ ...a, source: "guest" as const }));
assert.ok(!evaluateBadges(s3).earned.some((e) => e.id === "zero-incidents"));
assert.ok(evaluateBadges(s3).earned.some((e) => e.id === "clean-sweep"), "commendation counts guest");

// Streaks with freezes
const days = (start: string, n: number, skip: number[] = []) => {
  const out: number[] = [];
  const d0 = Date.parse(start);
  for (let i = 0; i < n; i++) if (!skip.includes(i)) { const d = new Date(d0 + i * 86400000); out.push(d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate()); }
  return out;
};
assert.equal(longestDailyStreak(days("2026-03-01", 30), 2), 30);
assert.equal(longestDailyStreak(days("2026-03-01", 32, [5, 10]), 2), 30, "two freezes in March bridge");
assert.equal(longestDailyStreak(days("2026-03-01", 33, [5, 10, 15]), 2), 17, "a third miss in one month breaks the streak");
const s4 = base();
s4.daily = days("2026-03-20", 32, [3, 20]).map((day, i) => ({ day, correct: true, at: i }));
const ids4 = evaluateBadges(s4).earned.map((e) => e.id);
assert.ok(ids4.includes("night-shift") && ids4.includes("on-call") && ids4.includes("sharp-eye") === false, ids4.join());

// Gates
const s5 = base();
s5.user.xp = 60000;
s5.certificates = ["core", "loop", "harbor", "vault", "gate", "grid"];
s5.daily = days("2026-01-01", 50).map((day, i) => ({ day, correct: true, at: i }));
assert.equal(evaluateBadges(s5).rank, "steward");
assert.ok(evaluateBadges(s5).earned.some((e) => e.id === "steward") && evaluateBadges(s5).earned.some((e) => e.id === "full-map"));
s5.consequences = [{ status: "missed", resolvedAt: 10 }];
assert.equal(rankGates(s5).missedIncidentRecently, true);
assert.equal(evaluateBadges(s5).rank, "architect");
});
