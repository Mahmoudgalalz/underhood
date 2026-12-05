import { flawCategory } from "@underhood/content/schema";
import { z } from "zod";
import { and, eq, inArray } from "drizzle-orm";
import { schema } from "@underhood/db";
import { normalizeBreakdown, rankFor } from "@underhood/game";
import { getFlaw, getMission } from "@/lib/content";
import { db } from "@/lib/env";
import { licensesOf } from "@/lib/game";
import { error, json } from "@/lib/http";
import { answerOf, ownIncident } from "@/lib/incidents";
import { purgeProfile } from "@/lib/profile";
import { checkBadges } from "@/lib/badges";
import { requireUser } from "@/lib/session";
import { xpEvent } from "@/lib/xp";

export const dynamic = "force-dynamic";
const Body = z.object({
  attemptId: z.string().max(64),
  category: flawCategory,
});

/**
 * Scores an incident trace. Right patch and right category: half the review points that approval
 * cost come back as XP, and the mission gets the Postmortem mark. Wrong: the answer is shown, and
 * any delegated license the culprit mission relied on drops back to earned until re-proven.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const c = await ownIncident(user, (await params).id);
  if (c instanceof Response) return c;
  if (c.status !== "fired") return error(409, "already_traced", "This incident is already closed.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request");

  const flaw = getFlaw(c.flawId)!;
  const culprit = await db().query.attempts.findFirst({ where: eq(schema.attempts.id, c.attemptId) });
  if (!culprit) return error(404, "not_found");
  const patchRight = body.data.attemptId === c.attemptId;
  const categoryRight = body.data.category === flaw.category;
  const correct = patchRight && categoryRight;
  const now = new Date();

  // What the shipped patch cost: review points for an approval (settled when this fired), or the
  // Outage finish points. Half comes back for a correct trace.
  const culpritMission = getMission(culprit.missionId);
  const nb = normalizeBreakdown(culprit.breakdown, culpritMission?.type ?? "assisted");
  const part = culpritMission?.type === "outage" ? "finish" : "review";
  const lost = Math.max(0, (nb?.max[part] ?? 0) - (nb?.parts[part] ?? 0));
  const xpGain = correct ? Math.round(lost * 0.5) : 0;
  const writes: any[] = [db().update(schema.consequences).set({ status: correct ? "traced" : "missed", resolvedAt: now }).where(eq(schema.consequences.id, c.id))];
  let licensesLost: string[] = [];
  if (correct) {
    const xp = user.xp + xpGain;
    writes.push(
      db().update(schema.attempts).set({ postmortem: true }).where(eq(schema.attempts.id, culprit.id)),
      db().update(schema.user).set({ xp, rank: rankFor(xp) }).where(eq(schema.user.id, user.id)),
    );
    if (xpGain) writes.push(xpEvent(user.id, xpGain, "incident", c.id));
  } else {
    const skills: string[] = [...(getMission(culprit.missionId)?.skills ?? [])];
    const owned = await licensesOf(user.id);
    licensesLost = owned.filter((l) => l.state === "delegated" && skills.includes(l.licenseId)).map((l) => l.licenseId);
    if (licensesLost.length)
      writes.push(
        db()
          .update(schema.userLicenses)
          .set({ state: "earned" })
          .where(and(eq(schema.userLicenses.userId, user.id), inArray(schema.userLicenses.licenseId, licensesLost))),
      );
  }
  await db().batch(writes as [any, ...any[]]);
  await purgeProfile(user.handle);
  return json({ correct, patchRight, categoryRight, xpGain, licensesLost, answer: answerOf(c), missionTitle: getMission(culprit.missionId)?.title, badges: await checkBadges(user.id) });
}
