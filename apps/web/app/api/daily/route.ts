import { z } from "zod";
import { schema } from "@underhood/db";
import { addDays, CATEGORY_LABEL, DAILY_TRIES, dayKey, msToNextDay, scoreDaily } from "@underhood/game";
import { checkBadges } from "@/lib/badges";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";
import { dailyPuzzle, dailyStats } from "@/lib/puzzles";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Today's Daily Diff: the same for everyone, no account needed. Guests check their answer in the
 * browser, so the answer comes with it (it is a daily puzzle, not an exam); signed-in results are
 * re-checked on POST. Cached at the edge until the next UTC midnight.
 */
export async function GET() {
  const now = new Date();
  const day = dayKey(now);
  const { number, puzzle } = dailyPuzzle(day);
  const ttl = Math.max(60, Math.floor(msToNextDay(now) / 1000));
  return json(
    {
      day,
      number,
      nextAt: new Date(now.getTime() + msToNextDay(now)).toISOString(),
      file: puzzle.file,
      code: puzzle.code,
      answer: { lines: puzzle.lines, category: puzzle.category, title: puzzle.title, why: puzzle.why },
    },
    { headers: { "cache-control": `public, max-age=${Math.min(ttl, 300)}, s-maxage=${ttl}` } },
  );
}

const Body = z.object({
  day: z.number().int(),
  /** Lines picked, in order. The first hit ends the line step. */
  picks: z.array(z.number().int().positive()).min(1).max(DAILY_TRIES),
  category: z.enum(Object.keys(CATEGORY_LABEL) as [keyof typeof CATEGORY_LABEL, ...(keyof typeof CATEGORY_LABEL)[]]).nullable(),
});

/** Records a signed-in player's result for the day. One row per day; replays are ignored. */
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", body.error.issues[0]?.message);
  const today = dayKey();
  const { day, picks, category } = body.data;
  // Yesterday stays open for a puzzle started just before midnight UTC.
  if (day !== today && day !== addDays(today, -1)) return error(400, "bad_day", "That puzzle is closed.");
  const { puzzle } = dailyPuzzle(day);
  const outcome = scoreDaily(picks, category, puzzle);
  const inserted = await db()
    .insert(schema.dailyResults)
    .values({ userId: user.id, day, tries: outcome.tries, correct: outcome.correct, categoryCorrect: outcome.categoryCorrect })
    .onConflictDoNothing()
    .returning({ day: schema.dailyResults.day });
  const replay = inserted.length === 0;
  const stats = await dailyStats(user.id, today);
  const badges = replay ? [] : await checkBadges(user.id);
  // On a replay the first result stands.
  const result = stats.history.find((r) => r.day === day) ?? { day, ...outcome };
  return json({ result, replay, ...stats, badges });
}
