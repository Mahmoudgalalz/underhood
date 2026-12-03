/** Pure scoring rules from the spec (Game systems). Shared by the server and the guest intro. */

export type Tier = "low" | "mid" | "high";
export type Rank = "intern" | "builder" | "reviewer" | "architect" | "steward";
export type MissionType = "manual" | "assisted" | "outage" | "hunt";
/** The scored parts of a mission. Which ones apply, and their weight, depends on the mission type. */
export type Part = "brief" | "verify" | "review" | "finish" | "deploy" | "ownership";

/**
 * Points per part for each mission type (each row sums to 100).
 * - Assisted: brief, review Echo's patch, deploy, own it.
 * - Hunt: as Assisted, plus Verify (check Echo's API claims against the docs) before Review.
 * - Outage: Echo drops mid-Generate; Finish (what the player completes) replaces Review and is
 *   scored by the hidden checks on what ships.
 * - Manual: no Echo. Code, deploy and own it.
 */
export const WEIGHTS: Record<MissionType, Partial<Record<Part, number>>> = {
  assisted: { brief: 20, review: 35, deploy: 15, ownership: 30 },
  hunt: { brief: 15, verify: 10, review: 30, deploy: 15, ownership: 30 },
  outage: { brief: 20, finish: 35, deploy: 15, ownership: 30 },
  manual: { deploy: 40, ownership: 60 },
};
/** The Assisted weights, the spec's reference table. */
export const POINTS = { brief: 20, review: 35, deploy: 15, ownership: 30 } as const;
/** Raw review points, before scaling to the mission type's review weight. */
export const REVIEW = { verdict: 20, category: 10, line: 5, max: 35, proofBonus: 10 } as const;
export const ENERGY = { start: 100, generate: 30, why: 10, hint: 20 } as const;
export const PASS_AT = 60;
export const MASTER_AT = 80;
/** Mastered also needs ownership at 80% of its weight (24 of 30 on an Assisted mission). */
export const MASTER_OWNERSHIP_SHARE = 0.8;
export const MASTER_OWNERSHIP_AT = POINTS.ownership * MASTER_OWNERSHIP_SHARE;

/** The phase list the stepper shows for each mission type. `id` is the client phase. */
export type PhaseId = "brief" | "generate" | "verify" | "review" | "code" | "finish" | "deploy" | "own";
export const PHASES: Record<MissionType, { id: PhaseId; label: string }[]> = {
  assisted: [
    { id: "brief", label: "Brief" },
    { id: "generate", label: "Generate" },
    { id: "review", label: "Review" },
    { id: "deploy", label: "Deploy" },
    { id: "own", label: "Own it" },
  ],
  hunt: [
    { id: "brief", label: "Brief" },
    { id: "generate", label: "Generate" },
    { id: "verify", label: "Verify" },
    { id: "review", label: "Review" },
    { id: "deploy", label: "Deploy" },
    { id: "own", label: "Own it" },
  ],
  outage: [
    { id: "brief", label: "Brief" },
    { id: "generate", label: "Generate" },
    { id: "finish", label: "Finish" },
    { id: "deploy", label: "Deploy" },
    { id: "own", label: "Own it" },
  ],
  manual: [
    { id: "brief", label: "Read" },
    { id: "code", label: "Code" },
    { id: "deploy", label: "Deploy" },
    { id: "own", label: "Own it" },
  ],
};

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
export interface ReviewScore {
  /** Raw points out of REVIEW.max (35). */
  points: number;
  verdictCorrect: boolean;
  categoryCorrect: boolean;
  lineCorrect: boolean;
}

/** Review: correct verdict 20 + correct flaw category 10 + correct line flagged 5 (raw, out of 35). */
export function scoreReview(review: ReviewInput, truth: VariantTruth): ReviewScore {
  const flawed = truth.flawCategories.length > 0;
  if (!flawed) {
    // SPEC-GAP: approving a clean patch earns the full 35 (there's nothing to categorize or flag).
    const ok = review.verdict === "approve";
    return { points: ok ? REVIEW.max : 0, verdictCorrect: ok, categoryCorrect: ok, lineCorrect: ok };
  }
  const verdictCorrect = review.verdict === "reject";
  const categoryCorrect = verdictCorrect && !!review.category && truth.flawCategories.includes(review.category);
  const lineCorrect = verdictCorrect && review.lines.some((l) => truth.flawLines[l.file]?.includes(l.line));
  const points = (verdictCorrect ? REVIEW.verdict : 0) + (categoryCorrect ? REVIEW.category : 0) + (lineCorrect ? REVIEW.line : 0);
  return { points, verdictCorrect, categoryCorrect, lineCorrect };
}

export interface Breakdown {
  type: MissionType;
  /** Points per part that applies to this mission type. Pending parts hold their provisional value. */
  parts: Partial<Record<Part, number>>;
  /** The weight of each part, for display. */
  max: Partial<Record<Part, number>>;
  /**
   * Parts that settle in production: an approved patch's review (and a Hunt's verify with it), and
   * an Outage's finish. They count in full for now; if what shipped fires an incident, the real
   * points replace them then. Shown as "pending" so the result screen gives nothing away.
   */
  pending: Part[];
  // Flat fields kept for the result screen, the profile and older stored rows.
  brief: number | null;
  review: number | null;
  deploy: number;
  ownership: number;
  total: number;
  status: "passed" | "mastered" | "failed";
  xp: number;
  energyLeft: number;
  /** False when the run was served a patch the player had already seen. It can pass, not master. */
  fresh: boolean;
}

export interface BreakdownInput {
  type: MissionType;
  /** Share earned per part, 0 to 1. Parts the type doesn't have are ignored. */
  share: Partial<Record<Part, number>>;
  testsPassed: boolean;
  energyUsed: number;
  pending?: Part[];
  fresh?: boolean;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));

export function breakdown(p: BreakdownInput): Breakdown {
  const w = WEIGHTS[p.type];
  const pending = (p.pending ?? []).filter((k) => w[k] !== undefined);
  const parts: Partial<Record<Part, number>> = {};
  for (const [k, max] of Object.entries(w) as [Part, number][]) {
    const share = k === "deploy" ? (p.testsPassed ? 1 : 0) : pending.includes(k) ? 1 : clamp01(p.share[k] ?? 0);
    parts[k] = Math.round(share * max);
  }
  return summarize(p.type, parts, pending, p.energyUsed, p.fresh ?? true);
}

function summarize(type: MissionType, parts: Partial<Record<Part, number>>, pending: Part[], energyUsed: number, fresh: boolean): Breakdown {
  const w = WEIGHTS[type];
  const total = Math.round(Object.values(parts).reduce((s, v) => s + (v ?? 0), 0));
  const ownership = parts.ownership ?? 0;
  const mastered = total >= MASTER_AT && ownership >= (w.ownership ?? 0) * MASTER_OWNERSHIP_SHARE && fresh;
  const status = mastered ? "mastered" : total >= PASS_AT ? "passed" : "failed";
  const manual = type === "manual";
  const energyLeft = manual ? 0 : Math.max(0, ENERGY.start - energyUsed);
  return {
    type,
    parts,
    max: { ...w },
    pending,
    brief: parts.brief ?? null,
    review: parts.review ?? null,
    deploy: parts.deploy ?? 0,
    ownership,
    total,
    status,
    xp: total + Math.round(energyLeft * 0.2),
    energyLeft,
    fresh,
  };
}

/**
 * Settle pending parts with their real points (when an incident fires from what shipped). Returns
 * the new breakdown and how many points were lost, which comes off the player's XP.
 */
export function settle(b: Breakdown, actual: Partial<Record<Part, number>>): { breakdown: Breakdown; lost: number } {
  const parts = { ...b.parts };
  let lost = 0;
  for (const k of b.pending) {
    const real = Math.max(0, Math.min(b.max[k] ?? 0, Math.round(actual[k] ?? b.parts[k] ?? 0)));
    lost += (parts[k] ?? 0) - real;
    parts[k] = real;
  }
  return { breakdown: summarize(b.type, parts, [], ENERGY.start - b.energyLeft, b.fresh), lost: Math.max(0, lost) };
}

/** Stored rows from before per-type weights: fill in the new fields. */
export function normalizeBreakdown(raw: unknown, type: MissionType): Breakdown | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Partial<Breakdown>;
  if (b.parts && b.max) return b as Breakdown;
  const parts: Partial<Record<Part, number>> = {};
  for (const k of Object.keys(WEIGHTS[type]) as Part[]) parts[k] = Number((b as Record<string, unknown>)[k] ?? 0);
  return { ...summarize(type, parts, [], ENERGY.start - (b.energyLeft ?? 0), b.fresh ?? true), ...b, parts, max: { ...WEIGHTS[type] }, pending: [], type } as Breakdown;
}
