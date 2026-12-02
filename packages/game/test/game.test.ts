import { test } from "node:test";
import assert from "node:assert/strict";
import { getMission, flaws } from "@underhood/content/server";
import { breakdown, diffLines, finish, gradeBrief, rankFor, runBrief, scoreReview, tierFor } from "../src/index";

test("brief tiers", () => {
  assert.equal(tierFor(0), "low");
  assert.equal(tierFor(39), "low");
  assert.equal(tierFor(40), "mid");
  assert.equal(tierFor(74), "mid");
  assert.equal(tierFor(75), "high");
});

test("ranks", () => {
  assert.equal(rankFor(0), "intern");
  assert.equal(rankFor(499), "intern");
  assert.equal(rankFor(500), "builder");
  assert.equal(rankFor(7000), "steward");
});

test("review scoring", () => {
  const truth = { flawCategories: ["missing-await"], flawLines: { "a.ts": [5] } };
  assert.equal(scoreReview({ verdict: "approve", lines: [] }, truth).points, 0);
  assert.equal(scoreReview({ verdict: "reject", lines: [] }, truth).points, 20);
  assert.equal(scoreReview({ verdict: "reject", category: "missing-await", lines: [] }, truth).points, 30);
  assert.equal(scoreReview({ verdict: "reject", category: "missing-await", lines: [{ file: "a.ts", line: 5 }] }, truth).points, 35);
  assert.equal(scoreReview({ verdict: "reject", category: "off-by-one", lines: [{ file: "a.ts", line: 5 }] }, truth).points, 25);
  const clean = { flawCategories: [], flawLines: {} };
  assert.equal(scoreReview({ verdict: "approve", lines: [] }, clean).points, 35);
  assert.equal(scoreReview({ verdict: "reject", category: "other", lines: [] }, clean).points, 0);
});

test("pass, master, xp", () => {
  const full = breakdown({ manual: false, brief: 20, review: 35, testsPassed: true, ownership: 30, energyUsed: 30 });
  assert.deepEqual([full.total, full.status, full.xp], [100, "mastered", 114]);
  const pass = breakdown({ manual: false, brief: 10, review: 20, testsPassed: true, ownership: 20, energyUsed: 100 });
  assert.deepEqual([pass.total, pass.status], [65, "passed"]);
  const lowOwn = breakdown({ manual: false, brief: 20, review: 35, testsPassed: true, ownership: 20, energyUsed: 30 });
  assert.equal(lowOwn.status, "passed", "80+ total but ownership < 24 is not mastered");
  const fail = breakdown({ manual: false, brief: 0, review: 0, testsPassed: false, ownership: 30, energyUsed: 30 });
  assert.equal(fail.status, "failed");
  const manual = breakdown({ manual: true, brief: null, review: null, testsPassed: true, ownership: 30, energyUsed: 0 });
  assert.deepEqual([manual.total, manual.status], [100, "mastered"]);
});

test("brief grading picks the tier's patch", async () => {
  const m = getMission("m2-forgotten-await")!;
  const empty = await runBrief(m, { goal: "", constraints: "", edgeCases: "", doneWhen: "" }, "s");
  assert.equal(empty.variant.tier, "low");
  const good = await runBrief(
    m,
    { goal: "Ship every package in parallel and wait for all deliveries", constraints: "Keep the same order as the input", edgeCases: "If a delivery fails, reject", doneWhen: "resolves after all arrive" },
    "s",
  );
  assert.equal(good.briefScore, 100);
  assert.equal(good.variant.tier, "high");
  assert.ok(!("flaws" in good.patch), "client payload has no flaw ids");
  const g = await gradeBrief(m.briefRubric, { goal: "make it wait for all of them", constraints: "", edgeCases: "", doneWhen: "" });
  assert.deepEqual(g.covered, ["waits-all"]);
});

test("finish: full mission flow scores", async () => {
  const m = getMission("m2-forgotten-await")!;
  const r = await finish(
    m,
    {
      briefScore: 50,
      variantId: "m2-mid",
      review: { verdict: "reject", category: "missing-await", lines: [{ file: "shipping.ts", line: 4 }] },
      testsPassed: true,
      answers: [
        { id: "q-order", order: ["done 0", "arrived a", "arrived b"] },
        { id: "q-why", text: "map returns the array of promises and Promise.all waits for all of them" },
        { id: "q-remove", choice: 1 },
      ],
      energyUsed: 30,
    },
    flaws,
  );
  assert.equal(r.breakdown.brief, 10);
  assert.equal(r.breakdown.review, 35);
  assert.equal(r.breakdown.ownership, 30);
  assert.equal(r.breakdown.total, 90);
  assert.equal(r.breakdown.status, "mastered");
  assert.equal(r.approvedFlawed, false);
  assert.equal(r.reveal?.flaws[0]?.id, "async-foreach");
});

test("diff", () => {
  const d = diffLines("a\nb\nc\n", "a\nx\nc\n");
  assert.deepEqual(d.map((l) => l.kind), ["same", "del", "add", "same"]);
  assert.equal(d[2]!.newNo, 2);
});
