import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { cleanSnippets, puzzles } from "@underhood/content/puzzles";
import type { CleanSnippet, Puzzle } from "@underhood/content/schema";
import { schema } from "@underhood/db";
import { addDays, dailyIndex, dailyNumber, dailyStreak, freezesLeft, GAUNTLET_GRACE_MS, GAUNTLET_MS, pickGauntlet } from "@underhood/game";
import { db } from "./env";

/** Today's (or any day's) Daily Diff. Array indexing only: the pool is compiled and pre-ordered. */
export function dailyPuzzle(day: number): { number: number; puzzle: Puzzle } {
  return { number: dailyNumber(day), puzzle: puzzles[dailyIndex(day, puzzles.length)]! };
}

export type DailyRow = { day: number; tries: number; correct: boolean; categoryCorrect: boolean };

/** Streak (with monthly freezes), freezes left this month and the last 30 days, from D1. */
export async function dailyStats(userId: string, today: number) {
  // Primary key (user_id, day) covers this; ints only, so a long history stays cheap.
  const rows = await db()
    .select({ day: schema.dailyResults.day, tries: schema.dailyResults.tries, correct: schema.dailyResults.correct, categoryCorrect: schema.dailyResults.categoryCorrect })
    .from(schema.dailyResults)
    .where(eq(schema.dailyResults.userId, userId))
    .orderBy(desc(schema.dailyResults.day))
    .limit(400);
  const { streak, frozen } = dailyStreak(
    rows.map((r) => r.day),
    today,
  );
  const since = addDays(today, -29);
  return {
    today: (rows.find((r) => r.day === today) as DailyRow | undefined) ?? null,
    streak,
    freezesLeft: freezesLeft(frozen, today),
    history: rows.filter((r) => r.day >= since) as DailyRow[],
  };
}

// ---------------------------------------------------------------- gauntlet

export type GauntletItem = { kind: "flawed"; puzzle: Puzzle } | { kind: "clean"; snippet: CleanSnippet };

export function gauntletItems(seed: string): GauntletItem[] {
  return pickGauntlet(seed, puzzles, cleanSnippets).map((p) =>
    p.kind === "flawed" ? { kind: "flawed", puzzle: puzzles[p.index]! } : { kind: "clean", snippet: cleanSnippets[p.index]! },
  );
}

/** What the client sees during a run: code only, no ids, no answers. */
export const publicItems = (items: GauntletItem[]) =>
  items.map((it) => {
    const s = it.kind === "flawed" ? it.puzzle : it.snippet;
    return { file: s.file, code: s.code };
  });

/** Seeds carry the mode so no extra column is needed: "t:" timed (ranked), "u:" untimed. */
export const isTimedSeed = (seed: string) => seed.startsWith("t:");

/** Top 20 for a week: each player's best timed run inside the limit, by correct desc, ms asc. */
export async function leaderboard(week: number) {
  const rows = await db().all<{ handle: string | null; correct: number; ms: number }>(sql`
    select u.handle as handle, r.correct as correct, r.ms as ms
    from (
      select user_id, correct, ms,
        row_number() over (partition by user_id order by correct desc, ms asc) as rn
      from gauntlet_runs
      where week = ${week} and finished_at is not null and seed like 't:%' and ms <= ${GAUNTLET_MS + GAUNTLET_GRACE_MS}
    ) r
    join user u on u.id = r.user_id
    where r.rn = 1
    order by r.correct desc, r.ms asc
    limit 20`);
  return rows.map((r, i) => ({ rank: i + 1, handle: r.handle ?? "anonymous", correct: r.correct, ms: r.ms }));
}

/** Runs started since the start of this UTC day (uses gauntlet_user_idx). */
export async function startsToday(userId: string, now = new Date()) {
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const [row] = await db()
    .select({ n: sql<number>`count(*)` })
    .from(schema.gauntletRuns)
    .where(and(eq(schema.gauntletRuns.userId, userId), gte(schema.gauntletRuns.startedAt, dayStart)));
  return row?.n ?? 0;
}
