import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { finish, MAX_ANSWER, ownershipQuestions, rankFor } from "@underhood/game";
import { flaws, getMission } from "@/lib/content";
import { db } from "@/lib/env";
import { fireDue, inPhase, licensesOf, ownAttempt, scheduleConsequence, scoredReview } from "@/lib/game";
import { aiBudget, aiGrader, aiUsageUpdate } from "@/lib/grader";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { purgeProfile } from "@/lib/profile";
import { checkBadges } from "@/lib/badges";
import { xpEvent } from "@/lib/xp";
import { recordMissionRun } from "@/lib/challenges-server";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const bad = inPhase(a, "own");
  if (bad) return bad;
  const held = (await licensesOf(user.id)).map((l) => l.licenseId);
  return json({ questions: ownershipQuestions(getMission(a.missionId)!, held) });
}

const Body = z.object({
  answers: z
    .array(z.object({ id: z.string().max(64), order: z.array(z.string().max(200)).max(10).optional(), text: z.string().max(MAX_ANSWER.write).optional(), choice: z.number().int().optional() }))
    .max(4),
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
  const scored = scoredReview(a);
  const licenses = await licensesOf(user.id);
  const budget = aiBudget(user);
  const grader = aiGrader(budget);
  const r = await finish(
    m,
    {
      briefScore: scored.briefScore,
      variantId: scored.variantId,
      review: scored.review,
      verify: a.verify,
      testsPassed: !!a.testsPassed,
      answers: body.data.answers,
      energyUsed: a.energyUsed,
      fresh: a.fresh,
      proofValid: !!a.proof?.valid,
      checks: a.shipped ? { passed: a.shipped.checksPassed, total: a.shipped.checksTotal } : null,
      licenses: licenses.map((l) => l.licenseId),
    },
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
  const completed = user.completedCount + 1;
  const now = new Date();
  // Consequences due now fire, and any approval they came from settles at its real value.
  const due = await fireDue(user.id, completed, now);
  const xp = Math.max(0, user.xp + xpGain - due.xpLost);

  const writes: any[] = [
    db()
      .update(schema.attempts)
      .set({
        phase: "done",
        status: b.status,
        ownershipScore: b.ownership,
        totalScore: b.total,
        // `settle` holds the real value of pending parts; it never reaches the client.
        breakdown: { ...b, xpGain, settle: r.settleParts, ...(a.shipped?.eventCapHit ? { eventCapHit: true } : {}) },
        completedAt: now,
        answers: [{ review: (a.answers as { review?: unknown }[] | null)?.[0]?.review ?? null }, ...body.data.answers],
      })
      .where(eq(schema.attempts.id, a.id)),
    db().update(schema.user).set({ xp, rank: rankFor(xp), completedCount: completed }).where(eq(schema.user.id, user.id)),
  ];
  // Ledger rows for the same change: the mission's gain, and what fired incidents took (after the floor at 0).
  const lostApplied = user.xp + xpGain - xp;
  if (xpGain) writes.push(xpEvent(user.id, xpGain, "mission", a.id));
  if (lostApplied) writes.push(xpEvent(user.id, -lostApplied, "incident", due.fired[0] ?? null));
  let licenseEarned: string | null = null;
  if (m.license && b.status === "mastered" && !licenses.some((l) => l.licenseId === m.license)) {
    licenseEarned = m.license;
    writes.push(db().insert(schema.userLicenses).values({ userId: user.id, licenseId: m.license, state: "earned" }).onConflictDoNothing());
  }
  // Echo answered a question on a licensed skill: that license is now delegated.
  for (const skill of r.delegated)
    if (licenses.some((l) => l.licenseId === skill && l.state === "earned"))
      writes.push(db().update(schema.userLicenses).set({ state: "delegated" }).where(and(eq(schema.userLicenses.userId, user.id), eq(schema.userLicenses.licenseId, skill))));
  // What shipped is what fires: flaws the hidden checks found in the deployed code.
  const schedule = scheduleConsequence(user.id, a.id, a.shipped?.flaws ?? [], completed);
  if (schedule) writes.push(schedule);
  writes.push(...due.writes);
  if (budget.calls) writes.push(aiUsageUpdate(user, budget.calls));
  await db().batch(writes as [any, ...any[]]);
  // Weekly challenges on this mission (mission and speedrun kinds). Never throws.
  const challenges = await recordMissionRun(user.id, { id: a.id, missionId: m.id, createdAt: a.createdAt, completedAt: now, totalScore: b.total, status: b.status });

  await purgeProfile(user.handle);
  return json({
    breakdown: { ...b, xpGain, ...(a.shipped?.eventCapHit ? { eventCapHit: true } : {}) },
    ownership: r.ownership,
    reveal: r.reveal,
    replay: r.replay,
    delegated: r.delegated,
    proofValid: a.proof ? a.proof.valid : null,
    xp,
    xpLost: due.xpLost,
    rank: rankFor(xp),
    licenseEarned,
    incident: due.fired[0] ?? null,
    challenges,
    badges: await checkBadges(user.id),
  });
}
