import { z } from "zod";
import { and, eq, lte } from "drizzle-orm";
import { schema } from "@underhood/db";
import { finish, ownershipQuestions, rankFor, type ReviewInput } from "@underhood/game";
import { flaws, getMission } from "@/lib/content";
import { db } from "@/lib/env";
import { inPhase, licensesOf, ownAttempt, uuidv7 } from "@/lib/game";
import { aiGrader, aiUsageUpdate } from "@/lib/grader";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { purgeProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const bad = inPhase(a, "own");
  if (bad) return bad;
  return json({ questions: ownershipQuestions(getMission(a.missionId)!) });
}

const Body = z.object({
  answers: z
    .array(z.object({ id: z.string().max(64), order: z.array(z.string().max(200)).max(10).optional(), text: z.string().max(2000).optional(), choice: z.number().int().optional() }))
    .max(3),
});

/**
 * Grades the answers and completes the attempt. One D1 batch: the attempt, XP/rank/completion
 * count, any license earned or delegated, consequence scheduling, and firing due consequences.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const bad = inPhase(a, "own");
  if (bad) return bad;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request");
  const m = getMission(a.missionId)!;
  const review = ((a.answers as { review?: ReviewInput }[] | null)?.[0]?.review ?? null) as ReviewInput | null;
  const grader = aiGrader(user);
  const r = await finish(
    m,
    { briefScore: a.briefScore, variantId: a.patchVariantId, review, testsPassed: !!a.testsPassed, answers: body.data.answers, energyUsed: a.energyUsed },
    flaws,
    grader,
  );
  const b = r.breakdown;

  // SPEC-GAP: XP only for improving on your best run of this mission (no farming by replaying).
  const prev = await db()
    .select({ breakdown: schema.attempts.breakdown })
    .from(schema.attempts)
    .where(and(eq(schema.attempts.userId, user.id), eq(schema.attempts.missionId, m.id), eq(schema.attempts.phase, "done")));
  const bestXp = Math.max(0, ...prev.map((p) => Number((p.breakdown as { xp?: number } | null)?.xp ?? 0)));
  const xpGain = Math.max(0, b.xp - bestXp);
  const xp = user.xp + xpGain;
  const completed = user.completedCount + 1;
  const now = new Date();
  const licenses = await licensesOf(user.id);

  const C = schema.consequences;
  const writes: any[] = [
    db()
      .update(schema.attempts)
      .set({ phase: "done", status: b.status, ownershipScore: b.ownership, totalScore: b.total, breakdown: { ...b, xpGain }, completedAt: now, answers: [{ review }, ...body.data.answers] })
      .where(eq(schema.attempts.id, a.id)),
    db().update(schema.user).set({ xp, rank: rankFor(xp), completedCount: completed }).where(eq(schema.user.id, user.id)),
  ];
  let licenseEarned: string | null = null;
  if (m.license && b.status === "mastered" && !licenses.some((l) => l.licenseId === m.license)) {
    licenseEarned = m.license;
    writes.push(db().insert(schema.userLicenses).values({ userId: user.id, licenseId: m.license, state: "earned" }).onConflictDoNothing());
  }
  // A later mission exercising an earned skill marks it delegated (Echo now does that part).
  for (const skill of m.skills)
    if (licenses.some((l) => l.licenseId === skill && l.state === "earned") && b.status !== "failed")
      writes.push(db().update(schema.userLicenses).set({ state: "delegated" }).where(and(eq(schema.userLicenses.userId, user.id), eq(schema.userLicenses.licenseId, skill))));
  // Approving a flawed patch schedules a delayed consequence per flaw.
  if (r.approvedFlawed)
    for (const flawId of r.variantFlaws) {
      const delay = flaws.find((f) => f.id === flawId)?.defaultDelayMissions ?? 2;
      writes.push(db().insert(C).values({ id: uuidv7(), userId: user.id, attemptId: a.id, flawId, fireAfterCompletions: completed + delay }));
    }
  // Fire anything due at this completion count.
  writes.push(
    db().update(C).set({ status: "fired", firedAt: now }).where(and(eq(C.userId, user.id), eq(C.status, "scheduled"), lte(C.fireAfterCompletions, completed))),
  );
  if (grader.calls) writes.push(aiUsageUpdate(user, grader.calls));
  await db().batch(writes as [any, ...any[]]);

  const fired = await db().select({ id: C.id }).from(C).where(and(eq(C.userId, user.id), eq(C.status, "fired"), eq(C.firedAt, now)));
  await purgeProfile(user.handle);
  return json({
    breakdown: { ...b, xpGain },
    ownership: r.ownership,
    reveal: r.reveal,
    xp,
    rank: rankFor(xp),
    licenseEarned,
    incident: fired[0]?.id ?? null,
  });
}
