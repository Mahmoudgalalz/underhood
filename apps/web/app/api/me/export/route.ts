import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { db } from "@/lib/env";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const S = schema;

/**
 * Data export: every row that belongs to the player, across all tables, as one JSON download.
 * One D1 batch (a single subrequest). Secrets are left out: session tokens and OAuth tokens are
 * credentials, not personal data, and would let anyone holding the file act as the player.
 */
export async function GET(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const d = db();
  const id = user.id;
  const [sessions, accounts, attempts, licenses, consequences, guestImports, badges, certificates, exams, daily, gauntlet, drills, reports, waitlist, districtWaitlist, xpEvents, challengeEntries, emailSends] =
    await d.batch([
      d
        .select({ id: S.session.id, createdAt: S.session.createdAt, expiresAt: S.session.expiresAt, ipAddress: S.session.ipAddress, userAgent: S.session.userAgent })
        .from(S.session)
        .where(eq(S.session.userId, id)),
      d
        .select({ id: S.account.id, providerId: S.account.providerId, accountId: S.account.accountId, scope: S.account.scope, createdAt: S.account.createdAt })
        .from(S.account)
        .where(eq(S.account.userId, id)),
      d.select().from(S.attempts).where(eq(S.attempts.userId, id)),
      d.select().from(S.userLicenses).where(eq(S.userLicenses.userId, id)),
      d.select().from(S.consequences).where(eq(S.consequences.userId, id)),
      d.select().from(S.guestImports).where(eq(S.guestImports.userId, id)),
      d.select().from(S.userBadges).where(eq(S.userBadges.userId, id)),
      d.select().from(S.certificates).where(eq(S.certificates.userId, id)),
      d.select().from(S.examAttempts).where(eq(S.examAttempts.userId, id)),
      d.select().from(S.dailyResults).where(eq(S.dailyResults.userId, id)),
      d.select().from(S.gauntletRuns).where(eq(S.gauntletRuns.userId, id)),
      d.select().from(S.drillStats).where(eq(S.drillStats.userId, id)),
      d.select().from(S.reports).where(eq(S.reports.userId, id)),
      d.select().from(S.waitlist).where(eq(S.waitlist.email, user.email)),
      d.select().from(S.districtWaitlist).where(eq(S.districtWaitlist.email, user.email)),
      d.select().from(S.xpEvents).where(eq(S.xpEvents.userId, id)),
      d.select().from(S.challengeEntries).where(eq(S.challengeEntries.userId, id)),
      d.select().from(S.emailSends).where(eq(S.emailSends.userId, id)),
    ]);
  const body = {
    exportedAt: new Date().toISOString(),
    note: "Everything Underhood stores about your account. Session and sign-in tokens are left out on purpose. Guest progress kept only in your browser is not here.",
    user,
    sessions,
    accounts,
    attempts,
    userLicenses: licenses,
    consequences,
    guestImports,
    userBadges: badges,
    certificates,
    examAttempts: exams,
    dailyResults: daily,
    gauntletRuns: gauntlet,
    drillStats: drills,
    reports,
    waitlist,
    districtWaitlist,
    xpEvents,
    challengeEntries,
    emailSends,
  };
  const name = `underhood-${user.handle ?? "export"}-${new Date().toISOString().slice(0, 10)}.json`;
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
