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
import { districtFile, docsFile, flawSchema, missionSchema, type Flaw, type Mission } from "../src/schema";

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
const docs = load<ReturnType<typeof docsFile.parse>>(join(root, "docs.yaml"), docsFile);
const missions = (yamls("missions").map((f) => load<Mission>(f, missionSchema)).filter(Boolean) as Mission[]).sort((a, b) => a.sortOrder - b.sortOrder);

// ---- Cross-reference / content check ----
const flawById = new Map(flaws.map((f) => [f.id, f]));
const namesIn = (files: Record<string, string>) => new Set([...Object.values(files).join("\n").matchAll(/\b(?:it|test)\(\s*["'`](.+?)["'`]/g)].map((x) => x[1]!));
const testNames = (m: Mission) => namesIn(m.detectors);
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
  const acceptance = namesIn(m.tests);
  for (const n of acceptance) if (names.has(n)) errors.push(`${m.id}: test "${n}" is both an acceptance test and a detector`);
  if (acceptance.size < 2) errors.push(`${m.id}: needs at least 2 acceptance tests (has ${acceptance.size})`);
  for (const f of Object.keys(m.detectors)) if (f in m.tests) errors.push(`${m.id}: detector file ${f} has the same name as a test file`);
  for (const q of m.ownershipQuestions)
    if (q.skill && world && !world.licenses.some((l) => l.id === q.skill)) errors.push(`${m.id}/${q.id}: unknown license ${q.skill}`);
  for (const v of m.patchVariants) {
    if (JSON.stringify(Object.keys(v.files).sort()) !== JSON.stringify(Object.keys(m.starterFiles).sort()))
      errors.push(`${m.id}/${v.id}: patch files must match starter file names`);
    for (const fid of v.flaws) {
      const flaw = flawById.get(fid);
      if (!flaw) { errors.push(`${m.id}/${v.id}: unknown flaw ${fid}`); continue; }
      if (!flaw.detectorTests.some((t) => names.has(t)))
        errors.push(`${m.id}/${v.id}: flaw ${fid} has no detector test in this mission's detectors (expects one of: ${flaw.detectorTests.join(", ")})`);
      if (flaw.category === "wrong-api" && m.type === "hunt" && !v.claims.some((c) => !c.real))
        errors.push(`${m.id}/${v.id}: carries ${fid} but no false claim to catch in Verify`);
    }
  }
}
// Every license needs a later mission where holding it saves a step (a delegatable question).
for (const l of world?.licenses ?? []) {
  const proof = missions.find((m) => m.id === l.proofMission);
  const later = missions.filter((m) => proof && m.sortOrder > proof.sortOrder && m.ownershipQuestions.some((q) => q.skill === l.id));
  if (!later.length) errors.push(`license ${l.id}: no later mission has a question it delegates`);
}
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
const docsTs = `${header}import type { DocEntry } from "../src/schema";
/** The in-game reference for Hunt missions. Public: it only lists real APIs. */
export const docEntries: DocEntry[] = ${JSON.stringify(docs?.entries ?? [], null, 2)};
`;
const flawsTs = `${header}import type { Flaw } from "../src/schema";
/** Flaw explanations are revealed after Deploy, so the library itself is public. */
export const flawLibrary: Flaw[] = ${JSON.stringify(flaws, null, 2)};
`;
if (!checkOnly) {
  mkdirSync(join(pkg, "generated"), { recursive: true });
  writeFileSync(join(pkg, "generated/intro.ts"), introTs);
  writeFileSync(join(pkg, "generated/flaws.ts"), flawsTs);
  writeFileSync(join(pkg, "generated/docs.ts"), docsTs);
  writeFileSync(join(pkg, "generated/public.ts"), pub);
  writeFileSync(join(pkg, "generated/server.ts"), server);
}
console.log(`content: ${missions.length} missions, ${flaws.length} flaws, ${world!.licenses.length} licenses ${checkOnly ? "checked" : "compiled"}`);
