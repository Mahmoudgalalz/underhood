import { getBadgeStats } from "@/lib/badge-stats";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Share of players per badge, counted once a day and cached at the edge. Public, no session. */
export async function GET() {
  const stats = await getBadgeStats();
  return json(stats, { headers: { "cache-control": "public, max-age=3600" } });
}
