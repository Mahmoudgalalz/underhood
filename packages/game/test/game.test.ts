import { test } from "node:test";
import assert from "node:assert/strict";
import { getMission, flaws } from "@underhood/content/server";
import { breakdown, diffLines, finish, flawsFromChecks, gradeBrief, gradeOwnership, looksLikeKeywordList, pickVariant, publicQuestions, rankFor, runBrief, scoreReview, settle, specText, tierFor, verifyShare, type Grader, type GradeTask } from "../src/index";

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
  const a = (brief: number, review: number, ownership: number, testsPassed = true, energyUsed = 30) =>
    breakdown({ type: "assisted", share: { brief: brief / 20, review: review / 35, ownership: ownership / 30 }, testsPassed, energyUsed });
  const full = a(20, 35, 30);
  assert.deepEqual([full.total, full.status, full.xp], [100, "mastered", 114]);
  const pass = a(10, 20, 20, true, 100);
  assert.deepEqual([pass.total, pass.status], [65, "passed"]);
  assert.equal(a(20, 35, 20).status, "passed", "80+ total but ownership < 24 is not mastered");
  assert.equal(a(0, 0, 30, false).status, "failed");
  const manual = breakdown({ type: "manual", share: { ownership: 1 }, testsPassed: true, energyUsed: 0 });
  assert.deepEqual([manual.total, manual.status, manual.parts.deploy, manual.parts.ownership], [100, "mastered", 40, 60]);
  const stale = breakdown({ type: "assisted", share: { brief: 1, review: 1, ownership: 1 }, testsPassed: true, energyUsed: 30, fresh: false });
  assert.equal(stale.status, "passed", "a run on an already-seen patch can't be Mastered");
  for (const t of ["assisted", "hunt", "outage", "manual"] as const) {
    const b = breakdown({ type: t, share: { brief: 1, verify: 1, review: 1, finish: 1, ownership: 1 }, testsPassed: true, energyUsed: 0 });
    assert.equal(b.total, 100, `${t} weights sum to 100`);
  }
});

test("pending parts count in full until production settles them", () => {
  const b = breakdown({ type: "assisted", share: { brief: 1, review: 0, ownership: 1 }, testsPassed: true, energyUsed: 30, pending: ["review"] });
  assert.equal(b.parts.review, 35);
  assert.equal(b.status, "mastered");
  const s = settle(b, { review: 0 });
  assert.equal(s.lost, 35);
  assert.deepEqual([s.breakdown.total, s.breakdown.status, s.breakdown.pending.length], [65, "passed", 0]);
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
  assert.ok(!("covered" in good), "only the count of covered items is returned");
  assert.equal(good.coveredCount, 4);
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
  assert.equal(r.reveal?.flaws[0]?.id, "async-foreach");
  assert.equal(r.replay?.better?.flawCount, 0, "brief replay shows the clean high-tier patch");
});

test("an approval is pending: nothing about the patch is revealed", async () => {
  const m = getMission("m2-forgotten-await")!;
  const r = await finish(m, { briefScore: 50, variantId: "m2-mid", review: { verdict: "approve", lines: [] }, testsPassed: true, answers: [], energyUsed: 30 }, flaws);
  assert.deepEqual(r.breakdown.pending, ["review"]);
  assert.equal(r.breakdown.review, 35);
  assert.equal(r.settleParts.review, 0);
  assert.equal(r.reveal, null);
  assert.equal(r.replay, null);
});

test("prove it with a test adds review points on a reject", async () => {
  const m = getMission("m2-forgotten-await")!;
  const base = { briefScore: 50, variantId: "m2-mid", review: { verdict: "reject" as const, category: "other", lines: [] }, testsPassed: true, answers: [], energyUsed: 30 };
  const without = await finish(m, base, flaws);
  const withProof = await finish(m, { ...base, proofValid: true }, flaws);
  assert.equal(without.breakdown.review, 20);
  assert.equal(withProof.breakdown.review, 30);
});

test("delegated questions: a held license answers its question", async () => {
  const m = getMission("m2-forgotten-await")!;
  const pub = publicQuestions(m.ownershipQuestions, ["event-loop-order"]);
  assert.equal(pub.find((q) => q.id === "q-order")!.kind, "delegated");
  const r = await finish(m, { briefScore: 0, variantId: "m2-high", review: { verdict: "approve", lines: [] }, testsPassed: true, answers: [], energyUsed: 30, licenses: ["event-loop-order"] }, flaws);
  assert.deepEqual(r.delegated, ["event-loop-order"]);
  assert.equal(r.ownership.find((q) => q.id === "q-order")!.credit, 1);
});

test("hunt: verify scores Echo's claims; outage: finish is pending", async () => {
  const hunt = getMission("m4-silent-failure")!;
  const low = hunt.patchVariants.find((v) => v.id === "m4-low")!;
  assert.equal(verifyShare(low, [{ id: "delay", real: false }, { id: "rejects", real: true }]), 1);
  assert.equal(verifyShare(low, [{ id: "delay", real: true }]), 0);
  const out = await finish(getMission("m7-retry-storm")!, { briefScore: 100, variantId: "m7-high", review: null, testsPassed: true, answers: [], energyUsed: 30, checks: { passed: 1, total: 2 } }, flaws);
  assert.deepEqual(out.breakdown.pending, ["finish"]);
  assert.equal(out.settleParts.finish, 18);
});

test("retries prefer an unseen patch; adaptive echo leans on missed categories", () => {
  const m = getMission("m2-forgotten-await")!;
  const first = pickVariant(m, "mid", "a");
  assert.equal(first.fresh, true);
  const again = pickVariant(m, "mid", "a", { seen: ["m2-mid"] });
  assert.notEqual(again.variant.id, "m2-mid");
  assert.equal(again.fresh, true);
  const all = pickVariant(m, "mid", "a", { seen: m.patchVariants.map((v) => v.id) });
  assert.equal(all.fresh, false);
  // m6: two flawed low/mid variants; with a heavy race-condition miss count the flawed one dominates
  const m6 = getMission("m6-double-charge")!;
  let flawed = 0;
  for (let i = 0; i < 50; i++) if (pickVariant(m6, "high", `s${i}`, { misses: { "race-condition": 50 }, flaws }).variant.flaws.length) flawed++;
  assert.ok(flawed === 0 || flawed > 25);
});

test("hidden checks map back to flaws", () => {
  const m = getMission("m2-forgotten-await")!;
  assert.deepEqual(flawsFromChecks(m, ["waits for every delivery before resolving"], flaws), ["async-foreach"]);
  assert.deepEqual(flawsFromChecks(m, [], flaws), []);
});

test("keyword lists are spotted", () => {
  assert.equal(looksLikeKeywordList({ goal: "wait, all, order, parallel", constraints: "reject, fail, error", edgeCases: "", doneWhen: "" }), true);
  assert.equal(looksLikeKeywordList({ goal: "Ship every package at the same time and wait for all of them", constraints: "Keep the order the ids came in", edgeCases: "One failed delivery rejects the batch", doneWhen: "" }), false);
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
  assert.equal(r.coveredCount, 2);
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
