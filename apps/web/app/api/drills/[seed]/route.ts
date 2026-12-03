import { z } from "zod";
import { sql } from "drizzle-orm";
import { schema } from "@underhood/db";
import { checkDrillOrder, generateDrill, isDrillSeed, publicDrill, type DrillDifficulty } from "@underhood/game";
import { checkBadges } from "@/lib/badges";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const Difficulty = z.coerce.number().int().min(1).max(3);
const Body = z.object({ difficulty: Difficulty, order: z.array(z.string().max(4)).min(1).max(6) });
/** One answer a second at most: cheaper than a counter, and no human drills faster. */
const MIN_GAP_MS = 1000;

const seedOf = async (params: Promise<{ seed: string }>) => {
  const n = Number((await params).seed);
  return isDrillSeed(n) ? n : null;
};

/** The drill for a seed: code and shuffled lines, never the answer. */
export async function GET(req: Request, { params }: { params: Promise<{ seed: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const seed = await seedOf(params);
  const difficulty = Difficulty.safeParse(new URL(req.url).searchParams.get("difficulty") ?? "2");
  if (seed === null || !difficulty.success) return error(400, "bad_request");
  return json({ drill: publicDrill(generateDrill(seed, difficulty.data as DrillDifficulty)) });
}

/**
 * Checks an order by re-generating the drill from its seed, then updates the running totals in one
 * upsert. The answer and the why come back only after the order is in.
 */
export async function POST(req: Request, { params }: { params: Promise<{ seed: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const seed = await seedOf(params);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (seed === null || !body.success) return error(400, "bad_request");
  const drill = generateDrill(seed, body.data.difficulty as DrillDifficulty);
  const correct = checkDrillOrder(drill.answer, body.data.order);
  const now = new Date();
  const S = schema.drillStats;
  const rows = await db()
    .insert(S)
    .values({ userId: user.id, correct: correct ? 1 : 0, total: 1, streak: correct ? 1 : 0, updatedAt: now })
    .onConflictDoUpdate({
      target: S.userId,
      set: {
        correct: sql`${S.correct} + ${correct ? 1 : 0}`,
        total: sql`${S.total} + 1`,
        streak: correct ? sql`${S.streak} + 1` : sql`0`,
        updatedAt: now,
      },
      setWhere: sql`${S.updatedAt} < ${now.getTime() - MIN_GAP_MS}`,
    })
    .returning();
  const stats = rows[0];
  if (!stats) return error(429, "rate_limited", "One drill at a time.");
  await checkBadges(user.id);
  return json({ correct, answer: drill.answer, why: drill.why, stats: { correct: stats.correct, total: stats.total, streak: stats.streak } });
}
