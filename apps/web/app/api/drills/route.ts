import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { db } from "@/lib/env";
import { json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The player's running drill totals (zeros before the first drill). */
export async function GET(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const row = await db().query.drillStats.findFirst({ where: eq(schema.drillStats.userId, user.id) });
  return json({ stats: { correct: row?.correct ?? 0, total: row?.total ?? 0, streak: row?.streak ?? 0 } });
}
