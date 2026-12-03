import { test } from "node:test";
import assert from "node:assert/strict";
import { flaws } from "@underhood/content/server";
import { cleanSnippets, puzzles } from "@underhood/content/puzzles";
import {
  addDays,
  dailyIndex,
  dailyNumber,
  dailyShareText,
  dailyStreak,
  freezesLeft,
  dayKey,
  isoWeek,
  msToNextDay,
  mutate,
  MutationError,
  pickGauntlet,
  scoreDaily,
  scoreGauntletItem,
  seededRandom,
  gauntletRanked,
  GAUNTLET_MS,
} from "../src/index";

const code = ["export async function f(id: string) {", "  try {", "    const v = await api.get(id);", "    return v.name;", "  } catch {", '    return "none";', "  }", "}"].join("\n");

test("replace: first occurrence, changed line reported", () => {
  const r = mutate(code, { kind: "replace", from: "v.name", to: "v.title" });
  assert.equal(r.code.split("\n")[3], "    return v.title;");
  assert.deepEqual(r.lines, [4]);
});

test("remove: text gone, no double space, line kept", () => {
  const r = mutate(code, { kind: "remove", text: "await " });
  assert.equal(r.code.split("\n")[2], "    const v = api.get(id);");
  assert.deepEqual(r.lines, [3]);
  const g = mutate("  if (!useNew) return old();", { kind: "remove", text: "if (!useNew)" });
  assert.equal(g.code, "  return old();");
});

test("a deletion that empties a line drops it and points at its neighbours", () => {
  const src = ["for (const c of chunks) {", "  work(c);", "  await new Promise((r) => setTimeout(r, 0));", "}", "done();"].join("\n");
  const r = mutate(src, { kind: "replace", from: "await new Promise((r) => setTimeout(r, 0))", to: "" });
  assert.equal(r.code, ["for (const c of chunks) {", "  work(c);", "}", "done();"].join("\n"));
  assert.deepEqual(r.lines, [2, 3]);
});

test("remove-try-catch unwraps and dedents the try body", () => {
  const r = mutate(code, { kind: "remove-try-catch" });
  assert.equal(r.code, ["export async function f(id: string) {", "  const v = await api.get(id);", "  return v.name;", "}"].join("\n"));
  assert.deepEqual(r.lines, [2, 3]);
});

test("multi-line replace reports every new line", () => {
  const r = mutate("a();\nawait store.incr(k);\nb();", { kind: "replace", from: "await store.incr(k);", to: "const n = await store.get(k);\nawait store.set(k, n + 1);" });
  assert.deepEqual(r.lines, [2, 3]);
});

test("errors: missing target, no-op, unknown kind", () => {
  assert.throws(() => mutate(code, { kind: "replace", from: "nope", to: "x" }), MutationError);
  assert.throws(() => mutate(code, { kind: "replace", from: "v.name", to: "v.name" }), MutationError);
  assert.throws(() => mutate(code, { kind: "rename" }), MutationError);
  assert.throws(() => mutate("const a = 1;", { kind: "remove-try-catch" }), MutationError);
});

test("every mutation kind used by the flaw library is supported", () => {
  for (const f of flaws) assert.ok(["replace", "remove", "remove-try-catch"].includes(String(f.mutation.kind)), `${f.id}: ${String(f.mutation.kind)}`);
});

test("compiled puzzles: 30+ combos, lines inside the code, short enough for a phone", () => {
  assert.ok(puzzles.length >= 30);
  assert.ok(cleanSnippets.length >= 10);
  for (const p of puzzles) {
    const n = p.code.split("\n").length;
    assert.ok(p.lines.length > 0 && p.lines.every((l) => l >= 1 && l <= n), p.id);
    assert.ok(n <= 16, p.id);
  }
  // Neighbouring days never repeat a snippet.
  for (let i = 1; i < puzzles.length; i++) assert.notEqual(puzzles[i]!.base, puzzles[i - 1]!.base);
});

test("days and puzzle numbers", () => {
  assert.equal(dayKey(new Date("2026-12-03T23:59:59Z")), 20261203);
  assert.equal(addDays(20261231, 1), 20270101);
  assert.equal(addDays(20270301, -1), 20270228);
  assert.equal(dailyNumber(20261201), 1);
  assert.equal(dailyNumber(20270101), 32);
  assert.equal(dailyIndex(20261201, 40), 0);
  assert.equal(dailyIndex(20261201 + 0, 40), dailyIndex(addDays(20261201, 40), 40));
  assert.equal(msToNextDay(new Date("2026-12-03T23:59:00Z")), 60_000);
});

test("streak: consecutive days, today optional, 2 freezes a month", () => {
  assert.deepEqual(dailyStreak([], 20261210), { streak: 0, freezesUsed: 0, frozen: [] });
  assert.equal(dailyStreak([20261208, 20261209, 20261210], 20261210).streak, 3);
  assert.equal(dailyStreak([20261208, 20261209], 20261210).streak, 2, "today not played yet");
  // One missed day is bridged by a freeze.
  assert.deepEqual(dailyStreak([20261205, 20261206, 20261208], 20261208), { streak: 3, freezesUsed: 1, frozen: [20261207] });
  // Three missed days in one month: only two freezes.
  assert.equal(dailyStreak([20261201, 20261203, 20261205, 20261207, 20261208], 20261208).streak, 4);
  // Freezes reset with the calendar month.
  assert.equal(freezesLeft(dailyStreak([20261205, 20261206, 20261208], 20261208).frozen, 20261208), 1);
  assert.equal(dailyStreak([20261128, 20261130, 20261202, 20261204, 20261205], 20261205).streak, 5);
  // A long gap ends it, and the freezes spent inside that gap aren't counted.
  assert.deepEqual(dailyStreak([20261201, 20261209, 20261210], 20261210), { streak: 2, freezesUsed: 0, frozen: [] });
});

test("daily scoring and share text", () => {
  const answer = { lines: [4, 5], category: "race-condition" as const };
  assert.deepEqual(scoreDaily([5], "race-condition", answer), { tries: 1, correct: true, categoryCorrect: true });
  assert.deepEqual(scoreDaily([1, 2, 4], "other", answer), { tries: 3, correct: true, categoryCorrect: false });
  assert.deepEqual(scoreDaily([1, 2, 3, 4], null, answer), { tries: 3, correct: false, categoryCorrect: false });
  assert.equal(dailyShareText(addDays(20261201, 41),{ tries: 1, correct: true, categoryCorrect: true }, "race-condition"), "Underhood #42 · 1 try · race condition");
  const missed = dailyShareText(20261203, { tries: 3, correct: false, categoryCorrect: false }, "missing-await", 4);
  assert.equal(missed, "Underhood #3 · missed · wrong category · 4-day streak");
  assert.ok(!/\d+:\d+|line/i.test(missed));
});

test("ISO weeks", () => {
  assert.equal(isoWeek(new Date("2026-12-03T12:00:00Z")), 202649);
  assert.equal(isoWeek(new Date("2027-01-01T12:00:00Z")), 202653);
  assert.equal(isoWeek(new Date("2027-01-04T00:00:00Z")), 202701);
});

test("gauntlet: seeded, 10 diffs, 3-4 clean, no snippet twice", () => {
  assert.equal(seededRandom("a")(), seededRandom("a")());
  for (const seed of ["t:1", "t:2", "u:abc", "t:zzz"]) {
    const set = pickGauntlet(seed, puzzles, cleanSnippets);
    assert.deepEqual(set, pickGauntlet(seed, puzzles, cleanSnippets));
    assert.equal(set.length, 10);
    const clean = set.filter((s) => s.kind === "clean").length;
    assert.ok(clean === 3 || clean === 4);
    const bases = set.map((s) => (s.kind === "clean" ? cleanSnippets : puzzles)[s.index]!.base);
    assert.equal(new Set(bases).size, 10);
  }
  assert.notDeepEqual(pickGauntlet("t:1", puzzles, cleanSnippets), pickGauntlet("t:2", puzzles, cleanSnippets));
});

test("gauntlet scoring and ranking", () => {
  assert.equal(scoreGauntletItem(null, { verdict: "approve" }), true);
  assert.equal(scoreGauntletItem(null, { verdict: "reject", line: 2 }), false);
  assert.equal(scoreGauntletItem({ lines: [3] }, { verdict: "reject", line: 3 }), true);
  assert.equal(scoreGauntletItem({ lines: [3] }, { verdict: "reject", line: 4 }), false);
  assert.equal(scoreGauntletItem({ lines: [3] }, { verdict: "reject" }), false);
  assert.equal(scoreGauntletItem({ lines: [3] }, null), false);
  assert.equal(gauntletRanked(true, GAUNTLET_MS), true);
  assert.equal(gauntletRanked(true, GAUNTLET_MS + 60_000), false);
  assert.equal(gauntletRanked(false, 1000), false);
});
