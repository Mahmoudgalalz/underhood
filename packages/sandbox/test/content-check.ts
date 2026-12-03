/**
 * Content check (runtime): for every mission, the solution passes all tests and the starter fails
 * one; every patch variant passes the acceptance tests (Deploy reveals nothing), each flaw is caught
 * by a hidden detector, clean variants pass the detectors, and outage hand-overs are unfinished.
 * A plain script rather than node:test: flawed code leaves stray rejections behind by design.
 */
import { getFlaw, missionContent } from "@underhood/content/server";
import { execute } from "../src/core";

process.on("unhandledRejection", () => {});
const problems: string[] = [];
let checks = 0;
const fails = async (files: Record<string, string>, tests: Record<string, string>) => {
  const out = await execute({ files, tests });
  return { out, failed: new Set(out.results.filter((r) => r.status === "fail").map((r) => r.name)) };
};

const names = (r: { results: { name: string }[] }) => r.results.map((x) => x.name);
for (const m of missionContent) {
  const t0 = performance.now();
  const all = { ...m.tests, ...m.detectors };
  const sol = await fails(m.solutionFiles, all);
  checks++;
  if (sol.out.error || sol.failed.size) problems.push(`${m.id}: solution fails [${[...sol.failed].join(", ")}] ${sol.out.error ?? ""}`);
  const total = sol.out.results.length;
  if (total < 3 || total > 8) problems.push(`${m.id}: has ${total} tests (3-8 expected)`);
  const st = await fails(m.starterFiles, all);
  checks++;
  if (!st.failed.size && !st.out.error) problems.push(`${m.id}: starter code already passes`);
  for (const v of m.patchVariants) {
    // Acceptance tests never give a flaw away: every variant passes them.
    const acc = await fails(v.files, m.tests);
    checks++;
    if (acc.failed.size || acc.out.error) problems.push(`${m.id}/${v.id}: fails acceptance tests [${[...acc.failed].join(", ")}] ${acc.out.error ?? ""}`);
    if (!names(acc.out).length) problems.push(`${m.id}/${v.id}: acceptance tests didn't run`);
    const det = await fails(v.files, m.detectors);
    checks++;
    if (!v.flaws.length && det.failed.size) problems.push(`${m.id}/${v.id}: clean variant fails detectors [${[...det.failed].join(", ")}]`);
    for (const id of v.flaws)
      if (!getFlaw(id)!.detectorTests.some((t) => det.failed.has(t))) problems.push(`${m.id}/${v.id}: flaw ${id} is not caught`);
    if (v.delivered) {
      // An outage hand-over is unfinished: the player has to complete it to pass acceptance.
      const d = await fails(v.delivered, m.tests);
      checks++;
      if (!d.failed.size && !d.out.error) problems.push(`${m.id}/${v.id}: the unfinished hand-over already passes acceptance`);
    }
  }
  console.log(`  ${m.id}: ${Math.round(performance.now() - t0)} ms`);
}
if (problems.length) {
  console.error(`✗ content runtime check:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}
console.log(`✓ content runtime check: ${checks} runs, every flaw caught`);
process.exit(0);
