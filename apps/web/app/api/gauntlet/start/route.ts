import { z } from "zod";
import { schema, uuidv7 } from "@underhood/db";
import { GAUNTLET_MS, GAUNTLET_STARTS_PER_DAY, isoWeek } from "@underhood/game";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";
import { gauntletItems, publicItems, startsToday } from "@/lib/puzzles";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const Body = z.object({ timed: z.boolean().default(true) });

/**
 * Starts a run: the server picks 10 diffs from a fresh seed it stores, and the clock starts now
 * (server time). The client gets code only, never which diffs are flawed or where.
 */
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = Body.safeParse(await req.json().catch(() => ({})));
  if (!body.success) return error(400, "bad_request");
  if ((await startsToday(user.id)) >= GAUNTLET_STARTS_PER_DAY)
    return error(429, "gauntlet_limit", `That's ${GAUNTLET_STARTS_PER_DAY} runs today. The Gauntlet opens again at midnight UTC.`);
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const seed = `${body.data.timed ? "t" : "u"}:${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  const id = uuidv7();
  const startedAt = new Date();
  await db().insert(schema.gauntletRuns).values({ id, userId: user.id, week: isoWeek(startedAt), seed, startedAt });
  return json({ id, timed: body.data.timed, limitMs: GAUNTLET_MS, startedAt: startedAt.toISOString(), items: publicItems(gauntletItems(seed)) });
}
