/**
 * District certification exam: a fresh set per attempt, built only from a server-stored seed, and
 * scored only from answers the server can check (orders, verdicts, picks). Never from test results
 * a browser reports. Pure functions on full content, so the server runs them on server-only content.
 *
 * Sections and weights (SPEC-GAP: the plan names the parts, not the weights):
 *   order drills   8 x 5 = 40   exact order
 *   review set     6 patches    scoreReview's 35 per patch, scaled to 40
 *   incident trace 1            right patch 12 + right category 8 = 20
 * Order drills are about the event loop, so only The Loop's exam has them. Other districts sit the
 * review set and the incident trace, and the score is scaled to 100 the same way.
 */
import type { Flaw, FlawCategory, Mission } from "@underhood/content/schema";
import { checkDrillOrder, generateDrill, mulberry32, shuffleWith, type DrillDifficulty, type PublicDrill } from "./drills";
import { REVIEW, scoreReview, type ReviewInput } from "./scoring";

export const EXAM = {
  durationMs: 30 * 60 * 1000,
  /** Network and clock slack on submit. */
  graceMs: 2 * 60 * 1000,
  retakeMs: 7 * 24 * 60 * 60 * 1000,
  passAt: 80,
  meritAt: 88,
  distinctionAt: 95,
  drillDifficulties: [1, 1, 2, 2, 2, 3, 3, 3] as DrillDifficulty[],
  drillPoints: 5,
  reviewCount: 6,
  reviewMax: 40,
  incidentCandidates: 5,
  incidentPatch: 12,
  incidentCategory: 8,
} as const;
export const EXAM_CATEGORIES: FlawCategory[] = ["race-condition", "missing-await", "unhandled-rejection", "off-by-one", "wrong-api", "other"];
/** Districts whose exam includes order drills. */
export const DRILL_DISTRICTS = ["loop"];

/** The flaw types offered in a district's exam: every category its missions offer, "other" last. */
export function examCategories(missions: Mission[], district: string): FlawCategory[] {
  const set = new Set(missions.filter((m) => m.district === district).flatMap((m) => m.categories ?? []));
  if (!set.size) return EXAM_CATEGORIES;
  const list = [...set].filter((c) => c !== "other");
  return set.has("other") ? [...list, "other"] : list;
}

export type ScoreBand = "pass" | "merit" | "distinction";
export function scoreBand(score: number): ScoreBand | null {
  if (score >= EXAM.distinctionAt) return "distinction";
  if (score >= EXAM.meritAt) return "merit";
  if (score >= EXAM.passAt) return "pass";
  return null;
}

/** A string seed (stored in D1) to a 32-bit integer: FNV-1a. */
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

type Variant = Mission["patchVariants"][number];
interface Ref {
  mission: Mission;
  variant: Variant;
}

/** The full paper, answers included. Server-side only; `publicPaper` strips it for the browser. */
export interface ExamPaper {
  drills: { key: string; seed: number; difficulty: DrillDifficulty }[];
  review: { key: string; missionId: string; variantId: string }[];
  incident: { flawId: string; candidates: { key: string; missionId: string; variantId: string }[]; culprit: string };
}

/**
 * Builds the paper for one attempt. Review: one patch from each of 6 of the district's missions,
 * 1 to 3 of them clean. Incident: a flaw with a production symptom, the patch that carries it, and
 * 4 decoys that don't, including the culprit mission's other patches, so the theme alone can't
 * give it away.
 */
export function buildExam(seed: string, content: { missions: Mission[]; flaws: Flaw[] }, district = "loop"): ExamPaper {
  const r = mulberry32(hashSeed(seed));
  const missions = content.missions.filter((m) => m.district === district && m.sortOrder > 0 && m.patchVariants.length > 0);
  const refs: Ref[] = missions.flatMap((mission) => mission.patchVariants.map((variant) => ({ mission, variant })));
  const flawById = new Map(content.flaws.map((f) => [f.id, f]));

  const drillSeeds = EXAM.drillDifficulties.map((difficulty, i) => ({ key: `d${i + 1}`, seed: Math.floor(r() * 0xffffffff), difficulty }));
  const drills = DRILL_DISTRICTS.includes(district) ? drillSeeds : [];

  // incident first, so the review set can avoid its patches
  const traceable = [...new Set(refs.flatMap((x) => x.variant.flaws))].filter((id) => flawById.get(id)?.incident).sort();
  const flawId = traceable[Math.floor(r() * traceable.length)]!;
  const carriers = refs.filter((x) => x.variant.flaws.includes(flawId));
  const culprit = carriers[Math.floor(r() * carriers.length)]!;
  const clean = refs.filter((x) => !x.variant.flaws.includes(flawId));
  const sameMission = clean.filter((x) => x.mission.id === culprit.mission.id);
  const others = shuffleWith(r, clean.filter((x) => x.mission.id !== culprit.mission.id));
  const decoys = [...sameMission, ...others].slice(0, EXAM.incidentCandidates - 1);
  const candidates = shuffleWith(r, [culprit, ...decoys]).map((x, i) => ({ key: `c${i + 1}`, missionId: x.mission.id, variantId: x.variant.id }));
  const used = new Set(candidates.map((c) => c.variantId));

  const chosen = shuffleWith(r, missions).slice(0, EXAM.reviewCount);
  const cleanCount = 1 + Math.floor(r() * 3);
  const review = shuffleWith(
    r,
    chosen.map((m, i) => {
      const wantClean = i < cleanCount;
      const pool = m.patchVariants.filter((v) => (v.flaws.length === 0) === wantClean);
      const fresh = pool.filter((v) => !used.has(v.id));
      const list = fresh.length ? fresh : pool.length ? pool : m.patchVariants;
      return { missionId: m.id, variantId: list[Math.floor(r() * list.length)]!.id };
    }),
  ).map((x, i) => ({ key: `r${i + 1}`, ...x }));

  return { drills, review, incident: { flawId, candidates, culprit: candidates.find((c) => c.variantId === culprit.variant.id)!.key } };
}

export interface PublicPaper {
  drills: ({ key: string } & Omit<PublicDrill, "seed">)[];
  review: { key: string; title: string; objective: string; files: { file: string; before: string; after: string }[] }[];
  incident: { symptom: string; candidates: { key: string; files: { file: string; code: string }[] }[] };
  categories: FlawCategory[];
}

/** What the browser sees: code and options. No seeds, variant ids, flaws or answers. */
export function publicPaper(paper: ExamPaper, content: { missions: Mission[]; flaws: Flaw[] }): PublicPaper {
  const find = (missionId: string, variantId: string) => {
    const mission = content.missions.find((m) => m.id === missionId)!;
    return { mission, variant: mission.patchVariants.find((v) => v.id === variantId)! };
  };
  return {
    drills: paper.drills.map((d) => {
      const g = generateDrill(d.seed, d.difficulty);
      return { key: d.key, difficulty: g.difficulty, code: g.code, options: g.options };
    }),
    review: paper.review.map((x) => {
      const { mission, variant } = find(x.missionId, x.variantId);
      return {
        key: x.key,
        title: mission.title,
        objective: mission.objective,
        files: Object.keys(variant.files).map((file) => ({ file, before: mission.starterFiles[file] ?? "", after: variant.files[file]! })),
      };
    }),
    incident: {
      symptom: content.flaws.find((f) => f.id === paper.incident.flawId)?.incident ?? "",
      candidates: paper.incident.candidates.map((c) => {
        const { variant } = find(c.missionId, c.variantId);
        return { key: c.key, files: Object.entries(variant.files).map(([file, code]) => ({ file, code })) };
      }),
    },
    categories: examCategories(content.missions, content.missions.find((m) => m.id === paper.review[0]?.missionId)?.district ?? "loop"),
  };
}

export interface ExamAnswers {
  drills: Record<string, string[]>;
  review: Record<string, ReviewInput>;
  incident: { candidate?: string; category?: string };
}

export interface ExamResult {
  score: number;
  passed: boolean;
  band: ScoreBand | null;
  sections: {
    drills: { points: number; max: number; correct: number; total: number };
    review: { points: number; max: number; verdictsCorrect: number; categoriesCorrect: number; linesCorrect: number; total: number };
    incident: { points: number; max: number; patchRight: boolean; categoryRight: boolean };
  };
}

export function scoreExam(paper: ExamPaper, answers: ExamAnswers, content: { missions: Mission[]; flaws: Flaw[] }): ExamResult {
  const flawById = new Map(content.flaws.map((f) => [f.id, f]));

  const drillsCorrect = paper.drills.filter((d) => checkDrillOrder(generateDrill(d.seed, d.difficulty).answer, answers.drills[d.key] ?? [])).length;
  const drills = { points: drillsCorrect * EXAM.drillPoints, max: paper.drills.length * EXAM.drillPoints, correct: drillsCorrect, total: paper.drills.length };

  let raw = 0;
  let verdictsCorrect = 0;
  let categoriesCorrect = 0;
  let linesCorrect = 0;
  for (const x of paper.review) {
    const variant = content.missions.find((m) => m.id === x.missionId)!.patchVariants.find((v) => v.id === x.variantId)!;
    const truth = { flawCategories: variant.flaws.map((f) => flawById.get(f)!.category), flawLines: variant.flawLines };
    const answer = answers.review[x.key];
    // an unanswered patch scores nothing, even a clean one
    if (!answer) continue;
    const s = scoreReview(answer, truth);
    raw += s.points;
    verdictsCorrect += +s.verdictCorrect;
    categoriesCorrect += +s.categoryCorrect;
    linesCorrect += +s.lineCorrect;
  }
  const perPatch = REVIEW.verdict + REVIEW.category + REVIEW.line;
  const reviewPoints = (raw / (perPatch * paper.review.length)) * EXAM.reviewMax;
  const review = { points: Math.round(reviewPoints * 10) / 10, max: EXAM.reviewMax, verdictsCorrect, categoriesCorrect, linesCorrect, total: paper.review.length };

  const patchRight = answers.incident.candidate === paper.incident.culprit;
  const categoryRight = answers.incident.category === flawById.get(paper.incident.flawId)?.category;
  const incident = { points: (patchRight ? EXAM.incidentPatch : 0) + (categoryRight ? EXAM.incidentCategory : 0), max: EXAM.incidentPatch + EXAM.incidentCategory, patchRight, categoryRight };

  // Out of 100 with drills (The Loop); scaled to 100 without them.
  const max = drills.max + EXAM.reviewMax + incident.max;
  const score = Math.round(((drills.points + reviewPoints + incident.points) / max) * 100);
  const band = scoreBand(score);
  return { score, passed: band !== null, band, sections: { drills, review, incident } };
}
