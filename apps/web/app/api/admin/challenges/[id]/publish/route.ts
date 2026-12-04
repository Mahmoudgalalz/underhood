import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { parseConfig, phaseOf } from "@/lib/challenges";
import { sendAnnouncementBatch } from "@/lib/challenge-email";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";

export const dynamic = "force-dynamic";
const W = schema.weeklyChallenges;

/**
 * Publishes a draft. If it has already started, the first announcement batch goes out now;
 * otherwise the hourly cron starts sending once the start arrives.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const id = (await params).id;
  const c = await db().query.weeklyChallenges.findFirst({ where: eq(W.id, id) });
  if (!c) return error(404, "not_found", "No such challenge.");
  if (c.status !== "draft") return error(409, "not_draft", "Only drafts can be published.");
  const cfg = parseConfig(c.kind, c.config);
  if (!cfg.ok) return error(400, "bad_config", cfg.error);
  if (phaseOf(c) === "ended") return error(400, "ended", "That window is over. Move the dates first.");
  const [published] = await db().update(W).set({ status: "published", updatedAt: new Date() }).where(eq(W.id, id)).returning();
  let emails: unknown = null;
  if (published && phaseOf(published) === "live") {
    emails = await sendAnnouncementBatch(published).catch((e: Error) => ({ error: e.message }));
  }
  return json({ ok: true, emails });
}
