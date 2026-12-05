import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { announcementFor } from "@/lib/challenge-email";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/env";
import { error } from "@/lib/http";

export const dynamic = "force-dynamic";

/** The announcement email as HTML (addressed to the admin), for the preview frame. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const c = await db().query.weeklyChallenges.findFirst({ where: eq(schema.weeklyChallenges.id, (await params).id) });
  if (!c) return error(404, "not_found", "No such challenge.");
  const msg = await announcementFor(c, admin.id);
  return new Response(msg.html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
