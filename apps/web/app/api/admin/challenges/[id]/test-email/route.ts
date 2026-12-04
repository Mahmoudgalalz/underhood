import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { sendTestAnnouncement } from "@/lib/challenge-email";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/env";
import { error, json, rateLimited } from "@/lib/http";

export const dynamic = "force-dynamic";
const W = schema.weeklyChallenges;

/** "Send test email to me": the announcement, to the admin's own address. Not recorded. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  if (await rateLimited(`test-email:${admin.id}`)) return error(429, "rate_limited", "Slow down a little.");
  const c = await db().query.weeklyChallenges.findFirst({ where: eq(W.id, (await params).id) });
  if (!c) return error(404, "not_found", "No such challenge.");
  try {
    await sendTestAnnouncement(c, admin);
  } catch (e) {
    return error(502, "email_failed", e instanceof Error ? e.message : "The email didn't send.");
  }
  return json({ ok: true, to: admin.email });
}
