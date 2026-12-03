import "server-only";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { schema } from "@underhood/db";
import { evaluateBadges, type BadgeState } from "./badge-rules";
import { db } from "./env";
import { purgeProfile } from "./profile";

/**
 * Badge check. Call after any event that can earn one (mission completion, incident trace, Daily
 * Diff, Gauntlet, drills, exam): `const badges = await checkBadges(user.id)` and return `badges`
 * in the JSON so the client can show the badge-earned moment.
 *
 * Cost: one D1 round trip of reads (a batch of 9 small selects, all on indexed user_id), pure
 * evaluation, then at most one write batch. It also keeps `user.rank` in step with the gated rank
 * (levels.ts), since it already has everything the gates need. Never throws: a badge problem must
 * not fail the request that called it.
 */
export async function checkBadges(userId: string): Promise<string[]> {
  try {
    const state = await loadState(userId);
    if (!state) return [];
    const { earned, rank } = evaluateBadges(state);
    const d = db();
    const writes = [];
    if (earned.length)
      writes.push(d.insert(schema.userBadges).values(earned.map((e) => ({ userId, badgeId: e.id, evidence: e.evidence }))).onConflictDoNothing());
    if (rank !== state.user.rank) writes.push(d.update(schema.user).set({ rank }).where(eq(schema.user.id, userId)));
    if (!writes.length) return [];
    await d.batch(writes as [any, ...any[]]);
    await purgeProfile(state.user.handle);
    return earned.map((e) => e.id);
  } catch (e) {
    console.error("checkBadges failed", e);
    return [];
  }
}

const t = (v: Date | number | null | undefined) => (v == null ? null : typeof v === "number" ? v : v.getTime());

async function loadState(userId: string): Promise<BadgeState | null> {
  const d = db();
  const A = schema.attempts;
  const [u, atts, cons, lic, owned, daily, runs, drills, certs] = await d.batch([
    d.select({ xp: schema.user.xp, rank: schema.user.rank, handle: schema.user.handle }).from(schema.user).where(eq(schema.user.id, userId)),
    d
      .select({
        id: A.id, missionId: A.missionId, status: A.status, verdict: A.verdict, variantId: A.patchVariantId, rejectCategory: A.rejectCategory,
        briefScore: A.briefScore, energyUsed: A.energyUsed, breakdown: A.breakdown, verify: A.verify, source: A.source, completedAt: A.completedAt,
      })
      .from(A)
      .where(and(eq(A.userId, userId), isNotNull(A.completedAt))),
    d.select({ status: schema.consequences.status, resolvedAt: schema.consequences.resolvedAt }).from(schema.consequences).where(eq(schema.consequences.userId, userId)),
    d.select({ id: schema.userLicenses.licenseId }).from(schema.userLicenses).where(eq(schema.userLicenses.userId, userId)),
    d.select({ id: schema.userBadges.badgeId }).from(schema.userBadges).where(eq(schema.userBadges.userId, userId)),
    d.select({ day: schema.dailyResults.day, correct: schema.dailyResults.correct, at: schema.dailyResults.createdAt }).from(schema.dailyResults).where(eq(schema.dailyResults.userId, userId)),
    d
      .select({ correct: schema.gauntletRuns.correct, ms: schema.gauntletRuns.ms })
      .from(schema.gauntletRuns)
      .where(and(eq(schema.gauntletRuns.userId, userId), isNotNull(schema.gauntletRuns.finishedAt))),
    d.select({ streak: schema.drillStats.streak }).from(schema.drillStats).where(eq(schema.drillStats.userId, userId)),
    d.select({ districtId: schema.certificates.districtId }).from(schema.certificates).where(and(eq(schema.certificates.userId, userId), isNull(schema.certificates.revokedAt))),
  ]);
  const user = u[0];
  if (!user) return null;
  return {
    user,
    attempts: atts.map((a) => ({ ...a, completedAt: t(a.completedAt) ?? 0 })),
    consequences: cons.map((c) => ({ status: c.status, resolvedAt: t(c.resolvedAt) })),
    licenses: lic.map((l) => l.id),
    owned: new Set(owned.map((b) => b.id)),
    daily: daily.map((r) => ({ day: r.day, correct: !!r.correct, at: t(r.at) ?? 0 })),
    gauntlet: runs.filter((r) => r.correct != null && r.ms != null).map((r) => ({ correct: r.correct!, ms: r.ms! })),
    drillStreak: drills[0]?.streak ?? 0,
    certificates: [...new Set(certs.map((c) => c.districtId))],
  };
}
