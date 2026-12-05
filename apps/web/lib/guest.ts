import "server-only";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { z } from "zod";
import { schema } from "@underhood/db";
import { finish, flawsFromChecks, gradeBrief, rankFor } from "@underhood/game";
import { flaws, missionContent } from "./content";
import { db } from "./env";
import { scheduleConsequence, uuidv7 } from "./game";
import type { SessionUser } from "./session";
import { xpEvent } from "./xp";

export const GUEST_COOKIE = "uh_guest";
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

export const Snapshot = z.object({
  missionId: z.string().max(64),
  brief: z.object({ goal: z.string().max(1000), constraints: z.string().max(1000), edgeCases: z.string().max(1000), doneWhen: z.string().max(1000) }),
  variantId: z.string().max(64).nullable(),
  review: z
    .object({ verdict: z.enum(["approve", "reject"]), category: z.string().max(40).optional(), lines: z.array(z.object({ file: z.string().max(64), line: z.number().int() })).max(40) })
    .nullable(),
  testResults: z.array(z.object({ name: z.string().max(200), status: z.enum(["pass", "fail"]) })).max(20),
  /** Hidden detector results on what shipped. */
  checks: z.array(z.object({ name: z.string().max(200), status: z.enum(["pass", "fail"]) })).max(20).default([]),
  answers: z.array(z.object({ id: z.string().max(64), order: z.array(z.string().max(200)).max(10).optional(), text: z.string().max(2000).optional(), choice: z.number().int().optional() })).max(3),
  energyUsed: z.number().int().min(0).max(100),
});
export type Snapshot = z.infer<typeof Snapshot>;

/**
 * Guest merge, on first sign-in: find this user's unclaimed snapshot (by guest cookie or by email,
 * so the magic link works on another device), recompute brief and review scores from server
 * content, take only test results from the client, and apply XP once (idempotent on guest id).
 */
export async function mergeGuest(user: SessionUser, guestId: string | null) {
  const G = schema.guestImports;
  const match = guestId ? or(eq(G.guestId, guestId), eq(G.email, user.email)) : eq(G.email, user.email);
  const row = await db().query.guestImports.findFirst({ where: and(match, isNull(G.userId)) });
  // Housekeeping the spec asks for: drop snapshots older than 7 days.
  const cleanup = db().delete(G).where(lt(G.createdAt, new Date(Date.now() - SEVEN_DAYS)));
  if (!row) {
    await cleanup;
    return null;
  }
  const snap = Snapshot.safeParse(row.snapshot);
  const m = snap.success ? missionContent.find((x) => x.id === snap.data.missionId && x.sortOrder === 0) : undefined;
  if (!snap.success || !m) {
    await db().batch([db().update(G).set({ userId: user.id }).where(eq(G.guestId, row.guestId)), cleanup]);
    return null;
  }
  const s = snap.data;
  const brief = await gradeBrief(m.briefRubric, s.brief);
  const variantId = s.variantId && m.patchVariants.some((v) => v.id === s.variantId) ? s.variantId : null;
  const expected = [...Object.values(m.tests).join("\n").matchAll(/\b(?:it|test)\(\s*["'`](.+?)["'`]/g)].map((x) => x[1]);
  const testsPassed = expected.every((n) => s.testResults.some((r) => r.name === n && r.status === "pass"));
  const checkNames = [...Object.values(m.detectors).join("\n").matchAll(/\b(?:it|test)\(\s*["'`](.+?)["'`]/g)].map((x) => x[1]!);
  const failed = checkNames.filter((n) => !s.checks.some((r) => r.name === n && r.status === "pass"));
  const shipped = new Set(flawsFromChecks(m, failed, flaws));
  const variant = m.patchVariants.find((v) => v.id === variantId);
  if (s.review?.verdict === "approve" && variant) for (const f of variant.flaws) shipped.add(f);
  const r = await finish(m, { briefScore: brief.score, variantId, review: s.review as any, testsPassed, answers: s.answers, energyUsed: s.energyUsed }, flaws);
  const b = r.breakdown;
  const xp = user.xp + b.xp;
  const now = new Date();
  const attemptId = uuidv7();
  await db().batch([
    // claim first: the unique guest id makes a concurrent second merge a no-op
    db().update(G).set({ userId: user.id }).where(and(eq(G.guestId, row.guestId), isNull(G.userId))),
    db().insert(schema.attempts).values({
      id: attemptId,
      userId: user.id,
      missionId: m.id,
      phase: "done",
      brief: s.brief,
      briefScore: brief.score,
      patchVariantId: variantId,
      verdict: s.review?.verdict ?? null,
      rejectCategory: s.review?.category ?? null,
      flaggedLines: s.review?.lines.map((l) => l.line) ?? [],
      testsPassed,
      testResults: s.testResults,
      ownershipScore: b.ownership,
      energyUsed: s.energyUsed,
      totalScore: b.total,
      status: b.status,
      breakdown: { ...b, xpGain: b.xp, settle: r.settleParts },
      shipped: { flaws: [...shipped], checksPassed: checkNames.length - failed.length, checksTotal: checkNames.length },
      answers: [{ review: s.review }, ...s.answers],
      source: "guest",
      completedAt: now,
    }),
    db().update(schema.user).set({ xp, rank: rankFor(xp), completedCount: user.completedCount + 1 }).where(eq(schema.user.id, user.id)),
    ...(b.xp ? [xpEvent(user.id, b.xp, "guest-import", attemptId)] : []),
    ...[scheduleConsequence(user.id, attemptId, [...shipped], user.completedCount + 1)].filter((q) => q !== null),
    cleanup,
  ]);
  return { attemptId, xp: b.xp };
}
