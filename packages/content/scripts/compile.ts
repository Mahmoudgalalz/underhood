/**
 * content/ YAML -> validated -> two generated modules:
 *   generated/public.ts  client-safe: no rubrics, no flaw ids per variant, no solutions, no tests
 *   generated/server.ts  everything (import only from Route Handlers)
 * `--check` validates and runs the structural content check without writing.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import ts from "typescript";
import { districtFile, flawSchema, missionSchema, puzzleSchema, type CleanSnippet, type Flaw, type Mission, type Puzzle, type PuzzleSource } from "../src/schema";
// The mutation engine lives in @underhood/game, which depends on this package; import the file
// directly (it is self-contained) rather than create a package cycle.
import { mutate } from "../../game/src/mutate";

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = resolve(pkg, "../../content");
const checkOnly = process.argv.includes("--check");
const errors: string[] = [];

function load<T>(file: string, schema: { safeParse(v: unknown): any }): T | undefined {
  const res = schema.safeParse(parse(readFileSync(file, "utf8")));
  if (!res.success) {
    errors.push(`${file.replace(root + "/", "content/")}:\n${res.error.issues.map((i: any) => `  - ${i.path.join(".")}: ${i.message}`).join("\n")}`);
    return undefined;
  }
  return res.data as T;
}
const yamls = (dir: string) => readdirSync(join(root, dir)).filter((f) => f.endsWith(".yaml")).sort().map((f) => join(root, dir, f));

const world = load<ReturnType<typeof districtFile.parse>>(join(root, "district.yaml"), districtFile);
const flaws = yamls("flaws").map((f) => load<Flaw>(f, flawSchema)).filter(Boolean) as Flaw[];
const missions = (yamls("missions").map((f) => load<Mission>(f, missionSchema)).filter(Boolean) as Mission[]).sort((a, b) => a.sortOrder - b.sortOrder);

// ---- Cross-reference / content check ----
const flawById = new Map(flaws.map((f) => [f.id, f]));
const testNames = (m: Mission) => new Set([...Object.values(m.tests).join("\n").matchAll(/\b(?:it|test)\(\s*["'`](.+?)["'`]/g)].map((x) => x[1]));
for (const m of missions) {
  if (world && !world.districts.some((d) => d.id === m.district)) errors.push(`${m.id}: unknown district ${m.district}`);
  for (const v of m.patchVariants)
    for (const [file, lines] of Object.entries(v.flawLines)) {
      const n = (v.files[file] ?? "").split("\n").length;
      if (!(file in v.files)) errors.push(`${m.id}/${v.id}: flawLines names unknown file ${file}`);
      else if (lines.some((l) => l > n)) errors.push(`${m.id}/${v.id}: flawLines past end of ${file}`);
    }
  const reqIds = m.spec.requirements.map((r) => r.id);
  for (const d of reqIds.filter((id, i) => reqIds.indexOf(id) !== i)) errors.push(`${m.id}: duplicate requirement id ${d}`);
  const qIds = m.ownershipQuestions.map((q) => q.id);
  for (const d of qIds.filter((id, i) => qIds.indexOf(id) !== i)) errors.push(`${m.id}: duplicate question id ${d}`);
  if (m.license && world && !world.licenses.some((l) => l.id === m.license)) errors.push(`${m.id}: unknown license ${m.license}`);
  const names = testNames(m);
  for (const v of m.patchVariants) {
    if (JSON.stringify(Object.keys(v.files).sort()) !== JSON.stringify(Object.keys(m.starterFiles).sort()))
      errors.push(`${m.id}/${v.id}: patch files must match starter file names`);
    for (const fid of v.flaws) {
      const flaw = flawById.get(fid);
      if (!flaw) { errors.push(`${m.id}/${v.id}: unknown flaw ${fid}`); continue; }
      if (!flaw.detectorTests.some((t) => names.has(t)))
        errors.push(`${m.id}/${v.id}: flaw ${fid} has no detector test in this mission (expects one of: ${flaw.detectorTests.join(", ")})`);
    }
  }
}
// ---- Puzzles (Daily Diff, Review Gauntlet) ----
const puzzleSources = yamls("puzzles").map((f) => load<PuzzleSource>(f, puzzleSchema)).filter(Boolean) as PuzzleSource[];
const parses = (file: string, code: string) => {
  const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  const diags = (sf as unknown as { parseDiagnostics: ts.DiagnosticWithLocation[] }).parseDiagnostics;
  return diags.map((d) => `line ${sf.getLineAndCharacterOfPosition(d.start).line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
};
const trimEnd = (s: string) => s.replace(/\s+$/, "");
const puzzles: Puzzle[] = [];
const cleanSnippets: CleanSnippet[] = [];
for (const p of puzzleSources) {
  const code = trimEnd(p.code);
  for (const e of parses(p.file, code)) errors.push(`puzzles/${p.id}: correct code does not parse (${e})`);
  cleanSnippets.push({ id: p.id, base: p.id, file: p.file, code });
  const seen = new Set<string>();
  for (const f of p.flaws) {
    const flaw = flawById.get(f.flaw);
    if (!flaw) {
      errors.push(`puzzles/${p.id}: unknown flaw ${f.flaw}`);
      continue;
    }
    if (seen.has(f.flaw)) errors.push(`puzzles/${p.id}: flaw ${f.flaw} listed twice`);
    seen.add(f.flaw);
    try {
      const r = mutate(code, f.mutation ?? flaw.mutation);
      if (!r.lines.length) throw new Error("no changed line");
      for (const e of parses(p.file, r.code)) errors.push(`puzzles/${p.id}/${f.flaw}: mutated code does not parse (${e})`);
      puzzles.push({ id: `${p.id}/${f.flaw}`, base: p.id, file: p.file, code: r.code, flaw: flaw.id, category: flaw.category, title: flaw.title, why: f.why, lines: r.lines });
    } catch (err) {
      errors.push(`puzzles/${p.id}/${f.flaw}: mutation does not apply: ${(err as Error).message}`);
    }
  }
}
// Mission patch variants with exactly one flaw (and its lines in one file) double as puzzles;
// clean variants join the Gauntlet's clean pool.
const firstSentence = (s: string) => (s.match(/^.*?[.!?](\s|$)/)?.[0] ?? s).trim();
for (const m of missions)
  for (const v of m.patchVariants) {
    const files = Object.entries(v.files);
    if (files.length !== 1) continue;
    const [file, raw] = files[0]!;
    const code = trimEnd(raw);
    if (code.split("\n").length > 16) continue;
    if (!v.flaws.length) cleanSnippets.push({ id: v.id, base: m.id, file, code });
    else if (v.flaws.length === 1 && v.flawLines[file]?.length) {
      const flaw = flawById.get(v.flaws[0]!);
      if (flaw) puzzles.push({ id: v.id, base: m.id, file, code, flaw: flaw.id, category: flaw.category, title: flaw.title, why: firstSentence(flaw.explanation), lines: v.flawLines[file]! });
    }
  }
if (puzzles.length < 30) errors.push(`puzzles: only ${puzzles.length} (snippet, flaw) combos; a month of Daily Diffs needs at least 30`);
const pids = puzzles.map((p) => p.id);
for (const d of pids.filter((id, i) => pids.indexOf(id) !== i)) errors.push(`puzzles: duplicate id ${d}`);

const ids = [...missions.map((m) => m.id), ...flaws.map((f) => f.id)];
for (const d of ids.filter((id, i) => ids.indexOf(id) !== i)) errors.push(`duplicate id ${d}`);

if (errors.length) {
  console.error(`content check failed:\n${errors.join("\n")}`);
  process.exit(1);
}

// ---- Emit ----
const publicMissions = missions.map((m) => ({
  id: m.id, district: m.district, sortOrder: m.sortOrder, type: m.type, title: m.title,
  objective: m.objective, stages: m.spec.stages, license: m.license ?? null, skills: m.skills,
}));
const header = "// GENERATED by packages/content/scripts/compile.ts from content/. Do not edit.\n";
const pub = `${header}export const districts = ${JSON.stringify(world!.districts, null, 2)} as const;
export const licenses = ${JSON.stringify(world!.licenses, null, 2)} as const;
export const missions = ${JSON.stringify(publicMissions, null, 2)} as const;
export type PublicMission = (typeof missions)[number];
`;
const server = `${header}import type { Flaw, Mission } from "../src/schema";
export * from "./public";
export const flaws: Flaw[] = ${JSON.stringify(flaws, null, 2)};
export const missionContent: Mission[] = ${JSON.stringify(missions, null, 2)};
export const getMission = (id: string) => missionContent.find((m) => m.id === id);
export const getFlaw = (id: string) => flaws.find((f) => f.id === id);
`;
// Mission 0 is played as a guest entirely in the browser (spec: Sign-up step 0), so its full
// content ships in a public bundle. Nothing in it is worth protecting.
const intro = missions.find((m) => m.sortOrder === 0);
const introTs = `${header}import type { Mission } from "../src/schema";
export const introMission: Mission = ${JSON.stringify(intro ?? null, null, 2)};
`;
const flawsTs = `${header}import type { Flaw } from "../src/schema";
/** Flaw explanations are revealed after Deploy, so the library itself is public. */
export const flawLibrary: Flaw[] = ${JSON.stringify(flaws, null, 2)};
`;
// Daily order: a stable hash order, nudged so neighbouring days differ in snippet and, where
// possible, in category. Adding a puzzle reshuffles the order, which only moves future days.
const fnv = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
};
const pool = [...puzzles].sort((a, b) => fnv(a.id) - fnv(b.id) || a.id.localeCompare(b.id));
const dailyOrder: Puzzle[] = [];
while (pool.length) {
  const last = dailyOrder[dailyOrder.length - 1];
  let i = pool.findIndex((p) => !last || (p.base !== last.base && p.category !== last.category));
  if (i < 0) i = pool.findIndex((p) => p.base !== last!.base);
  dailyOrder.push(...pool.splice(Math.max(0, i), 1));
}
const puzzlesTs = `${header}// Carries answers: import from server code only (Route Handlers), never from a client component.
import type { CleanSnippet, Puzzle } from "../src/schema";
/** Flawed snippets in Daily Diff order (day n gets entry (n - 1) % length). */
export const puzzles: Puzzle[] = ${JSON.stringify(dailyOrder, null, 2)};
/** Correct snippets: the Gauntlet's clean diffs. */
export const cleanSnippets: CleanSnippet[] = ${JSON.stringify(cleanSnippets, null, 2)};
`;

if (!checkOnly) {
  mkdirSync(join(pkg, "generated"), { recursive: true });
  writeFileSync(join(pkg, "generated/intro.ts"), introTs);
  writeFileSync(join(pkg, "generated/flaws.ts"), flawsTs);
  writeFileSync(join(pkg, "generated/public.ts"), pub);
  writeFileSync(join(pkg, "generated/server.ts"), server);
  writeFileSync(join(pkg, "generated/puzzles.ts"), puzzlesTs);
}
console.log(`content: ${missions.length} missions, ${flaws.length} flaws, ${world!.licenses.length} licenses, ${puzzles.length} puzzles (${cleanSnippets.length} clean) ${checkOnly ? "checked" : "compiled"}`);
