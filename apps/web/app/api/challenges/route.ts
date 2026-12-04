import { challengeLists } from "@/lib/challenges-server";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Current, upcoming (title and start only) and past challenges with their winners. Public. */
export async function GET() {
  return json(await challengeLists(), { headers: { "cache-control": "public, max-age=60, s-maxage=60" } });
}
