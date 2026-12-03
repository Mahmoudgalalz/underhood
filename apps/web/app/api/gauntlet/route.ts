import { GAUNTLET_MS, GAUNTLET_SIZE, GAUNTLET_STARTS_PER_DAY, isoWeek } from "@underhood/game";
import { json } from "@/lib/http";
import { leaderboard, startsToday } from "@/lib/puzzles";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** This week's leaderboard and how many runs the player has left today. */
export async function GET(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const week = isoWeek();
  const [board, started] = await Promise.all([leaderboard(week), startsToday(user.id)]);
  return json({ week, size: GAUNTLET_SIZE, limitMs: GAUNTLET_MS, runsLeft: Math.max(0, GAUNTLET_STARTS_PER_DAY - started), leaderboard: board });
}
