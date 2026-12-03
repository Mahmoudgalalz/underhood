import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedRank, gatedLevel, gatedLevelInfo, gatedRank, levelFor, levelInfo, MAX_LEVEL, RANK_LEVELS, rankForLevel, xpForLevel, type RankGates } from "../src/index";

const none: RankGates = { certificates: 0, reviewAccuracy: null, missedIncidentRecently: false };
const all: RankGates = { certificates: 6, reviewAccuracy: 0.95, missedIncidentRecently: false };

test("xp curve starts at 0, rises, and steepens", () => {
  assert.equal(xpForLevel(1), 0);
  assert.equal(xpForLevel(0), 0, "clamped below");
  assert.equal(xpForLevel(99), xpForLevel(MAX_LEVEL), "clamped above");
  let prevStep = 0;
  for (let n = 1; n < MAX_LEVEL; n++) {
    const s = xpForLevel(n + 1) - xpForLevel(n);
    assert.ok(s > 0 && s >= prevStep, `step ${n} grows`);
    prevStep = s;
  }
});

test("pacing: a level every mission or two early, weeks at the top", () => {
  const early = xpForLevel(2) - xpForLevel(1);
  assert.ok(early >= 50 && early <= 150, "first level is about one mission (~100 XP)");
  // The Loop pays roughly 1,000–1,400 XP: that's the end of Intern / early Builder.
  assert.ok(levelFor(1000) >= 9 && levelFor(1000) <= 11);
  assert.ok(levelFor(1400) >= 10 && levelFor(1400) <= 13);
  const top = xpForLevel(60) - xpForLevel(59);
  assert.ok(top >= 1500, "top levels take weeks of small XP");
});

test("levelFor inverts xpForLevel", () => {
  for (let n = 1; n <= MAX_LEVEL; n++) {
    assert.equal(levelFor(xpForLevel(n)), n);
    if (n > 1) assert.equal(levelFor(xpForLevel(n) - 1), n - 1);
  }
  assert.equal(levelFor(-5), 1);
  assert.equal(levelFor(10_000_000), MAX_LEVEL);
});

test("rank titles cover levels 1..60 without gaps", () => {
  assert.equal(RANK_LEVELS[0]!.from, 1);
  assert.equal(RANK_LEVELS.at(-1)!.to, MAX_LEVEL);
  for (let i = 1; i < RANK_LEVELS.length; i++) assert.equal(RANK_LEVELS[i]!.from, RANK_LEVELS[i - 1]!.to + 1);
  assert.equal(rankForLevel(9), "intern");
  assert.equal(rankForLevel(10), "builder");
  assert.equal(rankForLevel(25), "reviewer");
  assert.equal(rankForLevel(40), "architect");
  assert.equal(rankForLevel(55), "steward");
});

test("Intern and Builder have no gate", () => {
  assert.equal(gatedRank(0, none), "intern");
  assert.equal(gatedRank(xpForLevel(10), none), "builder");
  assert.equal(gatedLevel(xpForLevel(10), none), 10);
});

test("Reviewer needs a certificate and 80% accuracy; level caps at 24 until then", () => {
  const xp = xpForLevel(30);
  assert.equal(gatedRank(xp, none), "builder");
  assert.equal(gatedLevel(xp, none), 24);
  assert.equal(gatedRank(xp, { ...none, certificates: 1, reviewAccuracy: 0.79 }), "builder");
  assert.equal(gatedRank(xp, { ...none, certificates: 1, reviewAccuracy: null }), "builder", "too few verdicts");
  assert.equal(gatedRank(xp, { ...none, certificates: 0, reviewAccuracy: 1 }), "builder");
  assert.equal(gatedRank(xp, { ...none, certificates: 1, reviewAccuracy: 0.8 }), "reviewer");
  assert.equal(gatedLevel(xp, { ...none, certificates: 1, reviewAccuracy: 0.8 }), 30);
  const info = gatedLevelInfo(xp, none);
  assert.deepEqual([info.level, info.rank, info.capped], [24, "builder", true]);
});

test("Architect needs 3 certificates; Steward all 6 and no recent missed incident", () => {
  const xp = xpForLevel(MAX_LEVEL);
  assert.equal(gatedRank(xp, { ...all, certificates: 2 }), "reviewer");
  assert.equal(gatedLevel(xp, { ...all, certificates: 2 }), 39);
  assert.equal(gatedRank(xp, { ...all, certificates: 3 }), "architect");
  assert.equal(gatedRank(xp, { ...all, certificates: 5 }), "architect");
  assert.equal(gatedRank(xp, { ...all, missedIncidentRecently: true }), "architect");
  assert.equal(gatedLevel(xp, { ...all, missedIncidentRecently: true }), 54);
  assert.equal(gatedRank(xp, all), "steward");
  assert.equal(gatedLevel(xp, all), 60);
  assert.equal(allowedRank(all), "steward");
  // Gates never raise a rank above what XP gives.
  assert.equal(gatedRank(xpForLevel(12), all), "builder");
});

test("levelInfo caps by the stored rank, but never below Builder", () => {
  const xp = xpForLevel(30) + 10;
  assert.equal(levelInfo(xp, "builder").level, 24);
  assert.equal(levelInfo(xp, "intern").level, 24, "a stale Intern doesn't cap at 9");
  assert.equal(levelInfo(xp, "reviewer").level, 30);
  const i = levelInfo(xp, "reviewer");
  assert.deepEqual([i.floor, i.next, i.capped], [xpForLevel(30), xpForLevel(31), false]);
  assert.equal(levelInfo(xpForLevel(60), "steward").next, null);
});
