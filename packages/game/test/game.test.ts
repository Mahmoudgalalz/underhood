import { test } from "node:test";
import assert from "node:assert/strict";
import { getMission, flaws } from "@underhood/content/server";
import { breakdown, diffLines, finish, gradeBrief, gradeOwnership, publicQuestions, rankFor, runBrief, scoreReview, specText, tierFor, type Grader, type GradeTask } from "../src/index";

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

test("the grader gets the task and the spec as context", async () => {
  const m = getMission("m9-spec-first")!;
  const seen: GradeTask[] = [];
  const grader: Grader = async (rubric, _answer, task) => {
    seen.push(task!);
    return { covered: rubric.slice(0, 2).map((r) => r.id), items: rubric.map((r, i) => ({ id: r.id, covered: i < 2, note: `note ${r.id}` })), feedback: "tighten the failure case", source: "llm" };
  };
  const r = await runBrief(m, { goal: "share requests per key", constraints: "", edgeCases: "", doneWhen: "" }, "seed", grader);
  assert.equal(r.briefScore, 50);
  assert.equal(r.feedback, "tighten the failure case");
  assert.equal(r.missed[0]!.note, `note ${m.briefRubric[2]!.id}`);
  assert.equal(seen[0]!.kind, "brief");
  assert.match(seen[0]!.context!, /Requirements:\n- \[R1 · requirements\] Given several callers/);
});

test("write questions are graded per rubric item, in parallel with explain questions", async () => {
  const m = getMission("m11-after-the-storm")!;
  const kinds: string[] = [];
  const grader: Grader = async (rubric, _a, task) => {
    kinds.push(task?.artifact ?? task!.kind);
    return { covered: rubric.map((r) => r.id), source: "llm" };
  };
  const answers = [
    { id: "q-postmortem", text: "Summary: the repricing batch stopped on one failure..." },
    { id: "q-summary", text: "It proves the job ran, and alerting can fire when it's missing." },
    { id: "q-order", choice: 1 },
  ];
  const own = await gradeOwnership(m.ownershipQuestions, answers, grader, specText(m.spec));
  assert.equal(own.score, 30);
  assert.deepEqual(kinds.sort(), ["explain", "postmortem"]);
  const pm = own.per.find((p) => p.id === "q-postmortem")!;
  assert.equal(pm.items!.length, 5);
  assert.ok(pm.items!.every((i) => i.covered));
});

test("public write questions carry the outline but never the rubric", () => {
  const m = getMission("m10-dark-launch")!;
  const q = publicQuestions(m.ownershipQuestions).find((x) => x.id === "q-rollout")!;
  assert.equal(q.kind, "write");
  assert.ok("scaffold" in q && q.scaffold.length > 0);
  assert.ok(!("rubric" in q));
});

test("an empty written answer earns nothing and isn't sent to the grader", async () => {
  const m = getMission("m11-after-the-storm")!;
  let calls = 0;
  const grader: Grader = async (rubric) => (calls++, { covered: rubric.map((r) => r.id), source: "llm" });
  const own = await gradeOwnership(m.ownershipQuestions, [{ id: "q-postmortem", text: "  " }], grader);
  assert.equal(calls, 0);
  assert.equal(own.per.find((p) => p.id === "q-postmortem")!.credit, 0);
});
