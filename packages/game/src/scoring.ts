/** Pure scoring rules from the spec (Game systems). Shared by the server and the guest intro. */

export type Tier = "low" | "mid" | "high";
export type Rank = "intern" | "builder" | "reviewer" | "architect" | "steward";

export const POINTS = { brief: 20, review: 35, deploy: 15, ownership: 30 } as const;
export const REVIEW = { verdict: 20, category: 10, line: 5 } as const;
export const ENERGY = { start: 100, generate: 30, why: 10, hint: 20 } as const;
export const PASS_AT = 60;
export const MASTER_AT = 80;
export const MASTER_OWNERSHIP_AT = 24;

export const RANKS: { rank: Rank; xp: number }[] = [
  { rank: "intern", xp: 0 },
  { rank: "builder", xp: 500 },
  { rank: "reviewer", xp: 1500 },
  { rank: "architect", xp: 3500 },
  { rank: "steward", xp: 7000 },
];

export function tierFor(briefScore: number): Tier {
  if (briefScore >= 75) return "high";
  if (briefScore >= 40) return "mid";
  return "low";
}

export function rankFor(xp: number): Rank {
  let r: Rank = "intern";
  for (const x of RANKS) if (xp >= x.xp) r = x.rank;
  return r;
}
export function nextRank(xp: number): { rank: Rank; xp: number } | null {
  return RANKS.find((r) => r.xp > xp) ?? null;
}

export interface ReviewInput {
  verdict: "approve" | "reject";
  category?: string;
  lines: { file: string; line: number }[];
}
export interface VariantTruth {
  flawCategories: string[];
  flawLines: Record<string, number[]>;
}

/** Review: correct verdict 20 + correct flaw category 10 + correct line flagged 5. */
export function scoreReview(review: ReviewInput, truth: VariantTruth): { points: number; verdictCorrect: boolean; categoryCorrect: boolean; lineCorrect: boolean } {
  const flawed = truth.flawCategories.length > 0;
  if (!flawed) {
    // SPEC-GAP: approving a clean patch earns the full 35 (there's nothing to categorize or flag).
    const ok = review.verdict === "approve";
    return { points: ok ? 35 : 0, verdictCorrect: ok, categoryCorrect: ok, lineCorrect: ok };
  }
  const verdictCorrect = review.verdict === "reject";
  const categoryCorrect = verdictCorrect && !!review.category && truth.flawCategories.includes(review.category);
  const lineCorrect = verdictCorrect && review.lines.some((l) => truth.flawLines[l.file]?.includes(l.line));
  const points = (verdictCorrect ? REVIEW.verdict : 0) + (categoryCorrect ? REVIEW.category : 0) + (lineCorrect ? REVIEW.line : 0);
  return { points, verdictCorrect, categoryCorrect, lineCorrect };
}

export interface Breakdown {
  brief: number | null;
  review: number | null;
  deploy: number;
  ownership: number;
  total: number;
  status: "passed" | "mastered" | "failed";
  xp: number;
  energyLeft: number;
}

/**
 * Total score. Manual missions have no brief or review: SPEC-GAP, their deploy + ownership
 * (max 45) are scaled to 100 so pass/master thresholds mean the same thing.
 */
export function breakdown(p: { manual: boolean; brief: number | null; review: number | null; testsPassed: boolean; ownership: number; energyUsed: number }): Breakdown {
  const deploy = p.testsPassed ? POINTS.deploy : 0;
  const ownership = Math.max(0, Math.min(POINTS.ownership, Math.round(p.ownership)));
  const raw = p.manual ? ((deploy + ownership) * 100) / (POINTS.deploy + POINTS.ownership) : (p.brief ?? 0) + (p.review ?? 0) + deploy + ownership;
  const total = Math.round(raw);
  const status = total >= MASTER_AT && ownership >= MASTER_OWNERSHIP_AT ? "mastered" : total >= PASS_AT ? "passed" : "failed";
  const energyLeft = p.manual ? 0 : Math.max(0, ENERGY.start - p.energyUsed);
  return {
    brief: p.manual ? null : p.brief,
    review: p.manual ? null : p.review,
    deploy,
    ownership,
    total,
    status,
    xp: total + Math.round(energyLeft * 0.2),
    energyLeft,
  };
}
