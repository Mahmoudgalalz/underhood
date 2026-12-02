/**
 * Content check (runtime): for every mission, the solution passes all tests and the starter fails
 * one; for every patch variant, each flaw is caught by one of its detector tests; clean variants pass.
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

for (const m of missionContent) {
  const t0 = performance.now();
  const sol = await fails(m.solutionFiles, m.tests);
  checks++;
  if (sol.out.error || sol.failed.size) problems.push(`${m.id}: solution fails [${[...sol.failed].join(", ")}] ${sol.out.error ?? ""}`);
  if (sol.out.results.length < 3 || sol.out.results.length > 6) problems.push(`${m.id}: has ${sol.out.results.length} tests (3-6 expected)`);
  const st = await fails(m.starterFiles, m.tests);
  checks++;
  if (!st.failed.size && !st.out.error) problems.push(`${m.id}: starter code already passes`);
  for (const v of m.patchVariants) {
    const { failed } = await fails(v.files, m.tests);
    checks++;
    if (!v.flaws.length && failed.size) problems.push(`${m.id}/${v.id}: clean variant fails [${[...failed].join(", ")}]`);
    for (const id of v.flaws)
      if (!getFlaw(id)!.detectorTests.some((t) => failed.has(t))) problems.push(`${m.id}/${v.id}: flaw ${id} is not caught`);
  }
  console.log(`  ${m.id}: ${Math.round(performance.now() - t0)} ms`);
}
if (problems.length) {
  console.error(`✗ content runtime check:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}
console.log(`✓ content runtime check: ${checks} runs, every flaw caught`);
process.exit(0);
