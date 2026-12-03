/**
 * Levels and gated ranks (plan: "Badges, levels and shareable certificates").
 *
 * 60 levels on a steepening XP curve. The step from level n to n+1 is 55 + 8n + 0.55n² XP,
 * rounded to 5: about one level per mission early on (a Loop mission pays ~100 XP, the Loop
 * ~1,000–1,400, which lands a player around level 10), and ~2,400 XP per level at the top,
 * which is weeks of Daily Diff, drills and new districts.
 *
 * The five ranks are titles over level ranges. Reviewer and up are gated on certificates and
 * review quality, not XP alone, so they can't be ground out: a player whose XP is past a gate
 * stays at the top level of the highest rank the gates allow.
 */
import type { Rank } from "./scoring";

export const MAX_LEVEL = 60;
export const DISTRICT_COUNT = 6;

export const RANK_LEVELS: { rank: Rank; title: string; from: number; to: number }[] = [
  { rank: "intern", title: "Intern", from: 1, to: 9 },
  { rank: "builder", title: "Builder", from: 10, to: 24 },
  { rank: "reviewer", title: "Reviewer", from: 25, to: 39 },
  { rank: "architect", title: "Architect", from: 40, to: 54 },
  { rank: "steward", title: "Steward", from: 55, to: 60 },
];
const ORDER: Rank[] = RANK_LEVELS.map((r) => r.rank);

/** Gate thresholds. Review accuracy is measured over the last REVIEW_WINDOW verdicts. */
export const GATES = {
  reviewer: { certificates: 1, accuracy: 0.8 },
  architect: { certificates: 3 },
  steward: { certificates: DISTRICT_COUNT, incidentWindow: 20 },
  reviewWindow: 50,
  /** Fewer verdicts than this and accuracy doesn't count yet (one lucky mission isn't 80%). */
  minVerdicts: 20,
} as const;

/** What the next rank needs, shown when XP is past the gate. Keyed by the capped rank. */
export const GATE_HINT: Partial<Record<Rank, string>> = {
  builder: "Reviewer needs a certificate and 80% review accuracy",
  reviewer: "Architect needs 3 certificates",
  architect: "Steward needs all 6 certificates and no missed incident",
};

const step = (n: number) => Math.round((55 + 8 * n + 0.55 * n * n) / 5) * 5;
/** XP_TABLE[n] = total XP needed to reach level n (index 0 unused, level 1 = 0 XP). */
const XP_TABLE: number[] = [0, 0];
for (let n = 2; n <= MAX_LEVEL; n++) XP_TABLE[n] = XP_TABLE[n - 1]! + step(n - 1);

/** Total XP needed to reach level n (clamped to 1..60). */
export function xpForLevel(n: number): number {
  const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(n)));
  return XP_TABLE[l]!;
}

/** Level from XP alone, ignoring gates (1..60). */
export function levelFor(xp: number): number {
  let lo = 1;
  let hi = MAX_LEVEL;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (XP_TABLE[mid]! <= xp) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function rankForLevel(level: number): Rank {
  return RANK_LEVELS.find((r) => level >= r.from && level <= r.to)?.rank ?? (level < 1 ? "intern" : "steward");
}

export function rankTitle(rank: string): string {
  return RANK_LEVELS.find((r) => r.rank === rank)?.title ?? "Intern";
}

/** What the gates look at, all computed on the server. */
export interface RankGates {
  /** Valid (not revoked) district certificates. */
  certificates: number;
  /** Correct verdicts / verdicts over the last GATES.reviewWindow, or null with fewer than GATES.minVerdicts. */
  reviewAccuracy: number | null;
  /** A missed incident trace within the last 20 missions. */
  missedIncidentRecently: boolean;
}

/** The highest rank the gates allow (Intern and Builder have no gate). */
export function allowedRank(g: RankGates): Rank {
  if (g.certificates < GATES.reviewer.certificates || g.reviewAccuracy === null || g.reviewAccuracy < GATES.reviewer.accuracy) return "builder";
  if (g.certificates < GATES.architect.certificates) return "reviewer";
  if (g.certificates < GATES.steward.certificates || g.missedIncidentRecently) return "architect";
  return "steward";
}

const topLevel = (rank: Rank) => RANK_LEVELS.find((r) => r.rank === rank)!.to;
const minRank = (a: Rank, b: Rank) => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b);

/** Level capped at the top of the highest rank the gates allow. */
export function gatedLevel(xp: number, gates: RankGates): number {
  return Math.min(levelFor(xp), topLevel(allowedRank(gates)));
}

/** Rank title id for this XP, capped by the gates. */
export function gatedRank(xp: number, gates: RankGates): Rank {
  return minRank(rankForLevel(levelFor(xp)), allowedRank(gates));
}

export interface LevelInfo {
  level: number;
  rank: Rank;
  /** XP at the start of this level and of the next (null at level 60). */
  floor: number;
  next: number | null;
  /** True when XP is past a gate: the next level needs a certificate or better reviews, not XP. */
  capped: boolean;
}

/**
 * Level for display when the gates were already evaluated and stored as a rank (the user row's
 * `rank`, kept in sync by the badge check). Builder needs no gate, so a stored Intern never caps.
 */
export function levelInfo(xp: number, storedRank: string = "builder"): LevelInfo {
  const stored = (ORDER.includes(storedRank as Rank) ? storedRank : "builder") as Rank;
  const cap = ORDER.indexOf(stored) < ORDER.indexOf("builder") ? "builder" : stored;
  return levelInfoCapped(xp, cap);
}

export function levelInfoCapped(xp: number, cap: Rank): LevelInfo {
  const raw = levelFor(xp);
  const level = Math.min(raw, topLevel(cap));
  return { level, rank: rankForLevel(level), floor: xpForLevel(level), next: level < MAX_LEVEL ? xpForLevel(level + 1) : null, capped: raw > level };
}

/** levelInfo straight from the gates. */
export function gatedLevelInfo(xp: number, gates: RankGates): LevelInfo {
  return levelInfoCapped(xp, allowedRank(gates));
}
