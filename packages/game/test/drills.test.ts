import { test } from "node:test";
import assert from "node:assert/strict";
import { flaws, missionContent } from "@underhood/content/server";
import { buildExam, checkDrillOrder, DRILL_DIFFICULTIES, EXAM, generateDrill, hashSeed, publicDrill, publicPaper, scoreBand, scoreExam, type ExamAnswers } from "../src/index";

const content = { missions: missionContent, flaws };

test("drills are deterministic per seed and difficulty", () => {
  for (const { id } of DRILL_DIFFICULTIES)
    for (let seed = 0; seed < 50; seed++) assert.deepEqual(generateDrill(seed, id), generateDrill(seed, id));
  assert.notEqual(generateDrill(1, 2).code, generateDrill(2, 2).code);
});

test("drills have 3 to 6 distinct lines, a shuffled option list, and aren't top to bottom", () => {
  for (const { id, lines } of DRILL_DIFFICULTIES)
    for (let seed = 0; seed < 300; seed++) {
      const d = generateDrill(seed * 7919, id);
      assert.ok(d.answer.length >= lines[0] && d.answer.length <= lines[1], `${seed}/${id}: ${d.answer.length} lines`);
      assert.equal(new Set(d.answer).size, d.answer.length);
      assert.deepEqual([...d.options].sort(), [...d.answer].sort());
      assert.notDeepEqual(d.options, d.answer);
      const source = [...d.answer].sort();
      assert.notDeepEqual(d.answer, source, `${seed}/${id}: answer is source order`);
      assert.ok(d.why.length > 0);
      assert.ok(!d.code.includes("await Promise") && !d.code.includes("await new"), "no awaits of hand-made promises");
    }
});

test("the public drill carries no answer", () => {
  const d = generateDrill(42, 3);
  assert.deepEqual(Object.keys(publicDrill(d)).sort(), ["code", "difficulty", "options", "seed"]);
  assert.ok(checkDrillOrder(d.answer, d.answer));
  assert.ok(!checkDrillOrder(d.answer, d.options));
  assert.ok(!checkDrillOrder(d.answer, d.answer.slice(1)));
});

test("drill templates cover the event loop's moving parts", () => {
  const all = Array.from({ length: 200 }, (_, i) => generateDrill(i, (1 + (i % 3)) as 1 | 2 | 3).code).join("\n");
  for (const s of ["setTimeout(", "queueMicrotask(", "Promise.resolve()", "new Promise(", "await null", "async function", ", 10);"]) assert.ok(all.includes(s), s);
  assert.match(all, /await (load|step)\(\)/);
});

test("score bands", () => {
  assert.equal(scoreBand(79), null);
  assert.equal(scoreBand(80), "pass");
  assert.equal(scoreBand(88), "merit");
  assert.equal(scoreBand(95), "distinction");
});

test("exam paper is seeded and never leaks answers", () => {
  const a = buildExam("seed-a", content);
  assert.deepEqual(a, buildExam("seed-a", content));
  assert.notDeepEqual(a, buildExam("seed-b", content));
  assert.equal(a.drills.length, 8);
  assert.equal(a.review.length, EXAM.reviewCount);
  assert.equal(new Set(a.review.map((r) => r.missionId)).size, EXAM.reviewCount);
  assert.equal(a.incident.candidates.length, EXAM.incidentCandidates);
  const pub = JSON.stringify(publicPaper(a, content));
  for (const r of [...a.review, ...a.incident.candidates]) assert.ok(!pub.includes(r.variantId), "variant ids stay on the server");
  assert.ok(!pub.includes(a.incident.flawId));
  assert.ok(!pub.includes('"answer"') && !pub.includes('"seed"'));
  assert.notEqual(hashSeed("x"), hashSeed("y"));
});

test("every exam has clean and flawed patches, one incident culprit carrying the flaw", () => {
  for (let i = 0; i < 100; i++) {
    const p = buildExam(`s${i}`, content);
    const variants = p.review.map((r) => missionContent.find((m) => m.id === r.missionId)!.patchVariants.find((v) => v.id === r.variantId)!);
    const clean = variants.filter((v) => !v.flaws.length).length;
    assert.ok(clean >= 1 && clean <= 3, `exam ${i}: ${clean} clean`);
    const carriers = p.incident.candidates.filter((c) => missionContent.find((m) => m.id === c.missionId)!.patchVariants.find((v) => v.id === c.variantId)!.flaws.includes(p.incident.flawId));
    assert.deepEqual(carriers.map((c) => c.key), [p.incident.culprit]);
    assert.ok(flaws.find((f) => f.id === p.incident.flawId)!.incident);
  }
});

test("exam scoring: perfect answers score 100 with distinction, empty answers 0", () => {
  const p = buildExam("perfect", content);
  const perfect: ExamAnswers = { drills: {}, review: {}, incident: {} };
  for (const d of p.drills) perfect.drills[d.key] = generateDrill(d.seed, d.difficulty).answer;
  for (const r of p.review) {
    const v = missionContent.find((m) => m.id === r.missionId)!.patchVariants.find((x) => x.id === r.variantId)!;
    if (!v.flaws.length) perfect.review[r.key] = { verdict: "approve", lines: [] };
    else {
      const [file, lines] = Object.entries(v.flawLines)[0]!;
      perfect.review[r.key] = { verdict: "reject", category: flaws.find((f) => f.id === v.flaws[0])!.category, lines: [{ file, line: lines[0]! }] };
    }
  }
  perfect.incident = { candidate: p.incident.culprit, category: flaws.find((f) => f.id === p.incident.flawId)!.category };
  const res = scoreExam(p, perfect, content);
  assert.equal(res.score, 100);
  assert.equal(res.band, "distinction");
  assert.ok(res.passed);

  const empty = scoreExam(p, { drills: {}, review: {}, incident: {} }, content);
  assert.equal(empty.score, 0);
  assert.equal(empty.passed, false);

  // one wrong drill and a wrong incident category: 100 - 5 - 8 = 87, a pass but not merit
  const wrongDrill = { ...perfect, drills: { ...perfect.drills, d1: [...perfect.drills.d1!].reverse() }, incident: { ...perfect.incident, category: "off-by-one" } };
  const r2 = scoreExam(p, wrongDrill, content);
  assert.equal(r2.score, 87);
  assert.equal(r2.band, "pass");
});
