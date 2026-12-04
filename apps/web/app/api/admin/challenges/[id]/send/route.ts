import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { emailCounts, sendAnnouncementBatch } from "@/lib/challenge-email";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";

export const dynamic = "force-dynamic";
const W = schema.weeklyChallenges;

/** "Send now": one announcement batch, inside the same per-run and per-day caps as the cron. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const c = await db().query.weeklyChallenges.findFirst({ where: eq(W.id, (await params).id) });
  if (!c) return error(404, "not_found", "No such challenge.");
  if (c.status !== "published") return error(409, "not_published", "Publish it first.");
  const result = await sendAnnouncementBatch(c);
  return json({ result, emails: await emailCounts(c.id) });
}
