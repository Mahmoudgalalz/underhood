/**
 * Weekly challenges: the kinds, their config (validated with zod), the window rules and the
 * scoring. Pure: no D1 and no request context, so it runs in tests, Route Handlers and the
 * browser alike. The D1 side (entries, standings, mission hook) is lib/challenges-server.ts.
 *
 * Kinds
 *   review    N flawed or clean snippets from the Daily Diff puzzle pool, picked by a seed, so
 *             every player reviews the same set. Per snippet: a clean one approved is 2 points; a
 *             flawed one rejected with a flawed line flagged is 1, with the right category 1 more.
 *             Time taken breaks ties.
 *   mission   One existing mission. The score is the best totalScore of runs started and finished
 *             inside the window (the ownership route records it). Time breaks ties.
 *   speedrun  A mission against a par time: a passed run scores totalScore plus a speed bonus of
 *             0 to 100 (100 for instant, 50 at par, 0 at twice par). Failed runs don't count.
 */
import { z } from "zod";
import { missions } from "@underhood/content";
import type { FlawCategory } from "@underhood/content/schema";
import { CATEGORY_LABEL, seededRandom } from "@underhood/game";

export const CHALLENGE_KINDS = ["review", "mission", "speedrun"] as const;
export type ChallengeKind = (typeof CHALLENGE_KINDS)[number];
export const KIND_LABEL: Record<ChallengeKind, string> = { review: "Review set", mission: "Mission", speedrun: "Speedrun" };

const missionId = z
  .string()
  .min(1, "Pick a mission.")
  .refine((id) => missions.some((m) => m.id === id), "Unknown mission.");

export const reviewConfig = z
  .object({
    /** Picks the snippets. Same seed, same set for everyone. */
    seed: z.string().trim().min(1, "Seed is required.").max(64),
    count: z.number().int().min(3).max(12).default(8),
    cleanCount: z.number().int().min(0).max(6).default(2),
    timeLimitSec: z.number().int().min(60).max(1800).default(300),
    /** Scored runs per player. The set is the same each run, so keep it low. */
    maxAttempts: z.number().int().min(1).max(5).default(2),
  })
  .refine((c) => c.cleanCount < c.count, { message: "Leave at least one flawed snippet.", path: ["cleanCount"] });
export const missionConfig = z.object({ missionId });
export const speedrunConfig = z.object({ missionId, parMinutes: z.number().int().min(1).max(120).default(15) });

export type ReviewConfig = z.infer<typeof reviewConfig>;
export type MissionConfig = z.infer<typeof missionConfig>;
export type SpeedrunConfig = z.infer<typeof speedrunConfig>;
export type ChallengeConfig =
  | { kind: "review"; config: ReviewConfig }
  | { kind: "mission"; config: MissionConfig }
  | { kind: "speedrun"; config: SpeedrunConfig };

/** Validates a config for its kind. Returns the parsed config (defaults filled) or the first problem. */
export function parseConfig(kind: ChallengeKind, raw: unknown): { ok: true; value: ChallengeConfig } | { ok: false; error: string } {
  const schema = kind === "review" ? reviewConfig : kind === "mission" ? missionConfig : speedrunConfig;
  const r = schema.safeParse(raw ?? {});
  if (!r.success) {
    const i = r.error.issues[0];
    return { ok: false, error: i ? `${i.path.join(".") || "config"}: ${i.message}` : "Invalid config." };
  }
  return { ok: true, value: { kind, config: r.data } as ChallengeConfig };
}

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/;

/** The editable fields of a challenge, as the admin form sends them. */
export const challengeInput = z
  .object({
    slug: z.string().trim().regex(SLUG_RE, "Slug: 3 to 60 lowercase letters, digits and dashes."),
    title: z.string().trim().min(3).max(80),
    summary: z.string().trim().min(3).max(160),
    body: z.string().max(4000).default(""),
    kind: z.enum(CHALLENGE_KINDS),
    config: z.record(z.string(), z.unknown()),
    startsAt: z.number().int().positive(),
    endsAt: z.number().int().positive(),
  })
  .refine((c) => c.endsAt > c.startsAt, { message: "The end must be after the start.", path: ["endsAt"] });
export type ChallengeInput = z.infer<typeof challengeInput>;

// ---------------------------------------------------------------- window

const DAY = 86_400_000;

/** Next Monday 00:00 UTC (a week on if today is Monday) to Sunday 23:59 UTC. */
export function defaultWindow(now: Date = new Date()): { startsAt: number; endsAt: number } {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dow = now.getUTCDay(); // 0 Sunday, 1 Monday
  const ahead = ((8 - dow) % 7) || 7;
  const startsAt = today + ahead * DAY;
  return { startsAt, endsAt: startsAt + 7 * DAY - 60_000 };
}

export type ChallengePhase = "upcoming" | "live" | "ended";
export const phaseOf = (c: { startsAt: Date | number; endsAt: Date | number }, now = Date.now()): ChallengePhase => {
  const s = +c.startsAt;
  const e = +c.endsAt;
  return now < s ? "upcoming" : now <= e ? "live" : "ended";
};

// ---------------------------------------------------------------- review sets

export type ReviewPick = { kind: "flawed" | "clean"; index: number };

/**
 * The set from the seed: `cleanCount` clean snippets, the rest flawed, no base snippet twice,
 * shuffled. Indexes only; the caller holds the pools (as pickGauntlet does for the Gauntlet).
 */
export function pickReviewSet(seed: string, count: number, cleanCount: number, flawed: { base: string }[], clean: { base: string }[]): ReviewPick[] {
  const rnd = seededRandom(`challenge:${seed}`);
  const used = new Set<string>();
  const take = (pool: { base: string }[], kind: ReviewPick["kind"], n: number) => {
    const order = shuffle(
      pool.map((_, i) => i),
      rnd,
    );
    const out: ReviewPick[] = [];
    for (const i of order) {
      if (out.length >= n) break;
      if (used.has(pool[i]!.base)) continue;
      used.add(pool[i]!.base);
      out.push({ kind, index: i });
    }
    return out;
  };
  const cleanPicks = take(clean, "clean", Math.min(cleanCount, count));
  return shuffle([...cleanPicks, ...take(flawed, "flawed", count - cleanPicks.length)], rnd);
}

function shuffle<T>(a: T[], rnd: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export const FLAW_CATEGORIES = Object.keys(CATEGORY_LABEL) as FlawCategory[];
export const reviewAnswer = z
  .union([
    z.object({ verdict: z.literal("approve") }),
    z.object({
      verdict: z.literal("reject"),
      line: z.number().int().positive().optional(),
      category: z.enum(FLAW_CATEGORIES as [FlawCategory, ...FlawCategory[]]).nullable().optional(),
    }),
  ])
  .nullable();
export type ReviewAnswer = z.infer<typeof reviewAnswer>;

export type ReviewItemScore = { points: number; lineRight: boolean; categoryRight: boolean; verdictRight: boolean };
export const POINTS_PER_ITEM = 2;

/** One snippet. `item` is null for a clean snippet. */
export function scoreReviewItem(item: { lines: number[]; category: FlawCategory } | null, a: ReviewAnswer): ReviewItemScore {
  if (!a) return { points: 0, lineRight: false, categoryRight: false, verdictRight: false };
  if (!item) {
    const right = a.verdict === "approve";
    return { points: right ? POINTS_PER_ITEM : 0, lineRight: false, categoryRight: false, verdictRight: right };
  }
  if (a.verdict !== "reject") return { points: 0, lineRight: false, categoryRight: false, verdictRight: false };
  const lineRight = a.line !== undefined && item.lines.includes(a.line);
  const categoryRight = a.category === item.category;
  return { points: (lineRight ? 1 : 0) + (categoryRight ? 1 : 0), lineRight, categoryRight, verdictRight: true };
}

export function scoreReview(items: ({ lines: number[]; category: FlawCategory } | null)[], answers: ReviewAnswer[]) {
  const results = items.map((it, i) => scoreReviewItem(it, answers[i] ?? null));
  return { score: results.reduce((s, r) => s + r.points, 0), max: items.length * POINTS_PER_ITEM, results };
}

/** Network and rendering slack on top of a review set's time limit. */
export const REVIEW_GRACE_MS = 10_000;

// ---------------------------------------------------------------- missions and speedruns

/** 0 to 100: 100 for an instant run, 50 at par, 0 at twice par or slower. */
export const speedBonus = (ms: number, parMs: number) => Math.max(0, Math.min(100, Math.round(100 * (1 - ms / (2 * parMs)))));

/**
 * What a finished mission run is worth in a mission or speedrun challenge, or null when it
 * doesn't count (wrong mission, outside the window, a failed speedrun).
 */
export function missionRunScore(
  c: ChallengeConfig & { startsAt: number; endsAt: number },
  run: { missionId: string; createdAt: number; completedAt: number; totalScore: number; status: string },
): { score: number; timeMs: number } | null {
  if (c.kind === "review") return null;
  if (run.missionId !== c.config.missionId) return null;
  if (run.createdAt < c.startsAt || run.completedAt > c.endsAt) return null;
  const timeMs = Math.max(0, run.completedAt - run.createdAt);
  if (c.kind === "mission") return { score: Math.max(0, run.totalScore), timeMs };
  if (run.status !== "passed" && run.status !== "mastered") return null;
  return { score: Math.max(0, run.totalScore) + speedBonus(timeMs, c.config.parMinutes * 60_000), timeMs };
}

/** Higher score wins; on a tie the faster time does. */
export function isBetter(next: { score: number; timeMs: number | null }, prev: { score: number; timeMs: number | null } | null): boolean {
  if (!prev || prev.timeMs === null) return true;
  if (next.score !== prev.score) return next.score > prev.score;
  return (next.timeMs ?? Infinity) < prev.timeMs;
}

/** XP for taking part: once per challenge, on the first scored run. */
export const CHALLENGE_PARTICIPATION_XP = 25;

export const formatMs = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}` : `${m}:${String(s % 60).padStart(2, "0")}`;
};
