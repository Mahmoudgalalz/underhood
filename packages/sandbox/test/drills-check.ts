/**
 * Order drills: the sandbox is the answer key. Runs generated drills of every difficulty through the
 * real execution core and asserts the generator's event-loop model predicted the exact log order.
 * A plain script (like content-check.ts): each run waits on real timers, so it takes ~25 s.
 * `DRILLS=n` changes how many drills per difficulty (default 80, so 240 in all).
 */
// Relative import keeps the sandbox package free of a dependency on the game package.
import { DRILL_DIFFICULTIES, generateDrill } from "../../game/src/drills";
import { execute } from "../src/core";

const perLevel = Number(process.env.DRILLS ?? 80);
const problems: string[] = [];
let runs = 0;
const t0 = performance.now();
for (const { id: difficulty } of DRILL_DIFFICULTIES) {
  for (let i = 0; i < perLevel; i++) {
    // spread the seeds over the 32-bit space, deterministically
    const seed = (Math.imul(i + 1, 2654435761) ^ (difficulty << 28)) >>> 0;
    const drill = generateDrill(seed, difficulty);
    const out = await execute({ files: { "main.ts": drill.code }, entry: "main.ts" });
    runs++;
    const real = out.logs.join(" ");
    if (out.error || real !== drill.answer.join(" "))
      problems.push(`seed ${seed} difficulty ${difficulty}: model ${drill.answer.join(" ")} but sandbox ${real}${out.error ? ` (${out.error})` : ""}\n${drill.code}`);
  }
}
if (problems.length) {
  console.error(`✗ drills: ${problems.length} of ${runs} drills disagree with the sandbox:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log(`✓ drills: ${runs} generated drills match the sandbox's real output (${Math.round(performance.now() - t0)} ms)`);
process.exit(0);
