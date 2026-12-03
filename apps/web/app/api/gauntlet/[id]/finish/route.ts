import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { schema } from "@underhood/db";
import { GAUNTLET_SIZE, gauntletRanked, scoreGauntletItem } from "@underhood/game";
import { checkBadges } from "@/lib/badges";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";
import { gauntletItems, isTimedSeed, leaderboard } from "@/lib/puzzles";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const Verdict = z.union([z.object({ verdict: z.literal("approve") }), z.object({ verdict: z.literal("reject"), line: z.number().int().positive().optional() })]).nullable();
const Body = z.object({ verdicts: z.array(Verdict).max(GAUNTLET_SIZE) });

/**
 * Scores a run on the server: the set is rebuilt from the stored seed, time comes from the stored
 * start. Right = approve a clean diff, or reject a flawed one with a flawed line flagged.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const { id } = await params;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", body.error.issues[0]?.message);
  const run = await db().query.gauntletRuns.findFirst({ where: and(eq(schema.gauntletRuns.id, id), eq(schema.gauntletRuns.userId, user.id)) });
  if (!run) return error(404, "not_found", "No such run.");
  if (run.finishedAt) return error(409, "finished", "This run is already scored.");

  const finishedAt = new Date();
  const ms = finishedAt.getTime() - run.startedAt.getTime();
  const items = gauntletItems(run.seed);
  const results = items.map((it, i) => {
    const v = body.data.verdicts[i] ?? null;
    const flawed = it.kind === "flawed" ? it.puzzle : null;
    return {
      flawed: !!flawed,
      correct: scoreGauntletItem(flawed, v),
      verdict: v?.verdict ?? null,
      lines: flawed?.lines ?? [],
      title: flawed?.title ?? null,
      category: flawed?.category ?? null,
      why: flawed?.why ?? null,
    };
  });
  const correct = results.filter((r) => r.correct).length;
  // Only the first finish counts; a second request racing this one gets nothing back.
  const done = await db()
    .update(schema.gauntletRuns)
    .set({ finishedAt, correct, ms })
    .where(and(eq(schema.gauntletRuns.id, run.id), isNull(schema.gauntletRuns.finishedAt)))
    .returning({ id: schema.gauntletRuns.id });
  if (!done.length) return error(409, "finished", "This run is already scored.");

  const timed = isTimedSeed(run.seed);
  const [board, badges] = await Promise.all([leaderboard(run.week), checkBadges(user.id)]);
  return json({ correct, total: items.length, ms, timed, ranked: gauntletRanked(timed, ms), results, leaderboard: board, badges });
}
