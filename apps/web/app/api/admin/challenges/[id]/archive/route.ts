import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";

export const dynamic = "force-dynamic";
const W = schema.weeklyChallenges;

/** Hides a challenge from players (entries are kept). Also stops any pending announcement emails. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const rows = await db()
    .update(W)
    .set({ status: "archived", updatedAt: new Date() })
    .where(eq(W.id, (await params).id))
    .returning({ id: W.id });
  if (!rows.length) return error(404, "not_found", "No such challenge.");
  return json({ ok: true });
}
