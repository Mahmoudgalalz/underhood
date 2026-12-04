import { error, json } from "@/lib/http";
import { boardDistricts, getBoard, myRow, type BoardWindow } from "@/lib/leaderboard";
import { getUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * GET /api/leaderboard?window=all|week&district=<id>
 * The top 50 (cached for a minute) plus, when signed in, the caller's own row and place, even
 * outside the top 50 or hidden. `district` ranks missions passed there, then total best score.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const window = (q.get("window") ?? "week") as BoardWindow;
  if (window !== "all" && window !== "week") return error(400, "bad_request", "window is all or week.");
  const districts = boardDistricts();
  const district = q.get("district") || null;
  if (district && !districts.some((d) => d.id === district)) return error(404, "not_found", "No board for that district.");
  const user = await getUser(req);
  const [board, me] = await Promise.all([getBoard(window, district), user ? myRow(user, window, district) : null]);
  return json({ ...board, districts, me }, { headers: { "cache-control": "private, no-store" } });
}
