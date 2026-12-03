import { dayKey } from "@underhood/game";
import { json } from "@/lib/http";
import { dailyStats } from "@/lib/puzzles";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** A signed-in player's Daily Diff: today's stored result, streak, freezes left, last 30 days. */
export async function GET(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  return json(await dailyStats(user.id, dayKey()));
}
