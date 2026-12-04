/**
 * Daily Diff and Review Gauntlet rules, shared by the browser (guests keep results in
 * localStorage) and the Route Handlers (signed-in results in D1). Pure and cheap.
 */
import type { FlawCategory } from "@underhood/content/schema";

// ---------------------------------------------------------------- days (UTC)

/** Puzzle #1 went out on this UTC day. */
export const DAILY_EPOCH = 20261201;
export const DAILY_TRIES = 3;
/** "Night Shift" badge rule: up to 2 missed days a calendar month don't break a streak. */
export const FREEZES_PER_MONTH = 2;

/** YYYYMMDD of the UTC day. */
export const dayKey = (d: Date = new Date()) => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
export const dayToDate = (day: number) => new Date(Date.UTC(Math.floor(day / 10000), (Math.floor(day / 100) % 100) - 1, day % 100));
export const addDays = (day: number, n: number) => dayKey(new Date(dayToDate(day).getTime() + n * 86_400_000));
const dayDiff = (a: number, b: number) => Math.round((dayToDate(a).getTime() - dayToDate(b).getTime()) / 86_400_000);

/** The public puzzle number ("Underhood #42"). */
export const dailyNumber = (day: number) => dayDiff(day, DAILY_EPOCH) + 1;
/** Which entry of the (pre-shuffled) pool a day gets. Repeats only after the whole pool. */
export const dailyIndex = (day: number, poolSize: number) => (((dailyNumber(day) - 1) % poolSize) + poolSize) % poolSize;
/** Milliseconds until the next UTC midnight, when the next puzzle opens. */
export const msToNextDay = (now: Date = new Date()) => Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime();

/**
 * Consecutive days played up to today. Today not played yet doesn't break it. A missed day is
 * bridged by a freeze while its calendar month has freezes left; bridged days don't count.
 */
export function dailyStreak(played: Iterable<number>, today: number): { streak: number; freezesUsed: number; frozen: number[] } {
  const set = new Set(played);
  if (!set.size) return { streak: 0, freezesUsed: 0, frozen: [] };
  const first = Math.min(...set);
  const used = new Map<number, number>();
  let streak = 0;
  const frozen: number[] = [];
  let pending: number[] = []; // days bridged in the current gap, refunded if the streak ends inside it
  let d = set.has(today) ? today : addDays(today, -1);
  while (d >= first) {
    if (set.has(d)) {
      streak++;
      frozen.push(...pending);
      pending = [];
    } else {
      const month = Math.floor(d / 100);
      if ((used.get(month) ?? 0) >= FREEZES_PER_MONTH) break;
      used.set(month, (used.get(month) ?? 0) + 1);
      pending.push(d);
    }
    d = addDays(d, -1);
  }
  return { streak, freezesUsed: frozen.length, frozen };
}

/** Freezes still available in `today`'s calendar month. */
export const freezesLeft = (frozen: number[], today: number) =>
  Math.max(0, FREEZES_PER_MONTH - frozen.filter((d) => Math.floor(d / 100) === Math.floor(today / 100)).length);

export type DailyOutcome = { tries: number; correct: boolean; categoryCorrect: boolean };

/** Scores the line picks (in order, up to 3) and the named category. */
export function scoreDaily(picks: number[], category: string | null, answer: { lines: number[]; category: FlawCategory }): DailyOutcome {
  const capped = picks.slice(0, DAILY_TRIES);
  const hit = capped.findIndex((p) => answer.lines.includes(p));
  return { tries: hit >= 0 ? hit + 1 : capped.length, correct: hit >= 0, categoryCorrect: category === answer.category };
}

export const CATEGORY_LABEL: Record<FlawCategory, string> = {
  "race-condition": "race condition",
  "missing-await": "missing await",
  "unhandled-rejection": "unhandled rejection",
  "off-by-one": "off-by-one",
  "wrong-api": "wrong API",
  "shared-mutation": "shared mutation",
  "shallow-copy": "shallow copy",
  "memory-leak": "memory leak",
  "needless-copy": "needless copy",
  "status-handling": "status handling",
  "unsafe-retry": "unsafe retry",
  "missing-timeout": "missing timeout",
  "stale-cache": "stale cache",
  other: "other",
};

/** Spoiler-free: no code, no line numbers. "Underhood #42 · 1 try · race condition". */
export function dailyShareText(day: number, o: DailyOutcome, category: FlawCategory, streak?: number): string {
  const parts = [`Underhood #${dailyNumber(day)}`];
  parts.push(o.correct ? `${o.tries} ${o.tries === 1 ? "try" : "tries"}` : "missed");
  parts.push(o.categoryCorrect ? CATEGORY_LABEL[category] : "wrong category");
  if (streak && streak > 1) parts.push(`${streak}-day streak`);
  return parts.join(" · ");
}

// ---------------------------------------------------------------- gauntlet

export const GAUNTLET_SIZE = 10;
export const GAUNTLET_MS = 180_000;
/** Network and rendering slack on top of the 3 minutes before a timed run stops counting. */
export const GAUNTLET_GRACE_MS = 5_000;
export const GAUNTLET_STARTS_PER_DAY = 10;

/** ISO 8601 week as YYYYWW (weeks start Monday; week 1 holds the year's first Thursday). */
export function isoWeek(d: Date = new Date()): number {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((t.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return t.getUTCFullYear() * 100 + week;
}

/** Small seeded PRNG (FNV-1a hash -> mulberry32). Same seed, same sequence, on any runtime. */
export function seededRandom(seed: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type GauntletPick = { kind: "flawed" | "clean"; index: number };

/**
 * The run's 10 diffs from its seed: 3 or 4 clean, the rest flawed, no snippet twice, shuffled.
 * Only indexes come back; the caller holds the pools.
 */
export function pickGauntlet(seed: string, flawed: { base: string }[], clean: { base: string }[]): GauntletPick[] {
  const rnd = seededRandom(seed);
  const cleanCount = 3 + Math.floor(rnd() * 2);
  const used = new Set<string>();
  const take = (pool: { base: string }[], kind: GauntletPick["kind"], n: number) => {
    const order = pool.map((_, i) => i);
    shuffle(order, rnd);
    const out: GauntletPick[] = [];
    for (const i of order) {
      if (out.length >= n) break;
      if (used.has(pool[i]!.base)) continue;
      used.add(pool[i]!.base);
      out.push({ kind, index: i });
    }
    return out;
  };
  const picks = [...take(clean, "clean", cleanCount), ...take(flawed, "flawed", GAUNTLET_SIZE - cleanCount)];
  return shuffle(picks, rnd);
}

function shuffle<T>(a: T[], rnd: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export type GauntletVerdict = { verdict: "approve" | "reject"; line?: number } | null;

/** Clean: approve is right. Flawed: reject is right only with a flawed line flagged. */
export function scoreGauntletItem(item: { lines: number[] } | null, v: GauntletVerdict): boolean {
  if (!v) return false;
  if (!item) return v.verdict === "approve";
  return v.verdict === "reject" && v.line !== undefined && item.lines.includes(v.line);
}

/** Leaderboard eligibility: a timed run finished inside the limit. */
export const gauntletRanked = (timed: boolean, ms: number) => timed && ms <= GAUNTLET_MS + GAUNTLET_GRACE_MS;
