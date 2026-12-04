import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { schema } from "@underhood/db";
import { challengeAnnouncementEmail, sendEmail, sendEmailBatch } from "./email";
import { runEmailBatch, runLimit } from "./email-batch";
import { cf, db } from "./env";
import { unsubscribeToken, unsubscribeUrl, verifyUnsubscribeToken } from "./unsubscribe";

/**
 * Weekly challenge announcement emails. One email per player per challenge, tracked in
 * email_sends (kind "challenge-announce", ref = challenge id), so reruns resume and never resend.
 *
 * Who: every player with a verified email and settings.challengeEmail !== false.
 * When: from the hourly cron once a published challenge's start has arrived (publishing one that
 * has already started counts), and from "Send now" on the admin page.
 * How many: CHALLENGE_EMAILS_PER_RUN per run, and at most CHALLENGE_EMAILS_PER_DAY a UTC day,
 * because Resend's free tier is 100 a day shared with magic links and the other emails
 * (docs/LAUNCH.md). Raise both on a paid plan.
 */
export const CHALLENGE_EMAILS_PER_RUN = 40;
export const CHALLENGE_EMAILS_PER_DAY = 40;
export const ANNOUNCE_KIND = "challenge-announce";

const U = schema.user;
const S = schema.emailSends;
const W = schema.weeklyChallenges;

const eligible = sql`${U.emailVerified} = 1 and coalesce(json_extract(${U.settings}, '$.challengeEmail'), 1) != 0`;

type Recipient = { userId: string; email: string };
type Challenge = typeof W.$inferSelect;

function secret() {
  const s = cf().BETTER_AUTH_SECRET;
  if (!s) throw new Error("BETTER_AUTH_SECRET is not set");
  return s;
}

export async function announcementFor(c: Pick<Challenge, "slug" | "title" | "summary" | "startsAt" | "endsAt">, userId: string) {
  const app = cf().APP_URL;
  const t = await unsubscribeToken(secret(), userId);
  return challengeAnnouncementEmail({
    appUrl: app,
    slug: c.slug,
    title: c.title,
    summary: c.summary,
    startsAt: +c.startsAt,
    endsAt: +c.endsAt,
    unsubscribeUrl: await unsubscribeUrl(app, secret(), userId),
    unsubscribeApiUrl: `${app}/api/unsubscribe?u=${encodeURIComponent(userId)}&t=${t}`,
  });
}

/** Sent today (UTC) across all challenges: the daily budget's used part. */
async function sentToday(now = new Date()) {
  const dayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const [r] = await db()
    .select({ n: sql<number>`count(*)` })
    .from(S)
    .where(and(eq(S.kind, ANNOUNCE_KIND), eq(S.status, "sent"), sql`${S.sentAt} >= ${dayStart}`));
  return r?.n ?? 0;
}

/** One batch for one challenge. */
export async function sendAnnouncementBatch(c: Challenge, opts: { perRun?: number } = {}) {
  const d = db();
  const limit = runLimit(opts.perRun ?? CHALLENGE_EMAILS_PER_RUN, CHALLENGE_EMAILS_PER_DAY, await sentToday());
  if (!c.announcedAt) await d.update(W).set({ announcedAt: new Date() }).where(and(eq(W.id, c.id), isNull(W.announcedAt)));
  const result = await runEmailBatch<Recipient>(
    {
      pending: (n) =>
        d
          .select({ userId: U.id, email: U.email })
          .from(U)
          .where(and(eligible, sql`not exists (select 1 from email_sends s where s.user_id = ${U.id} and s.kind = ${ANNOUNCE_KIND} and s.ref_id = ${c.id})`))
          .orderBy(U.createdAt)
          .limit(n),
      async claim(ids) {
        // D1 allows 100 bound parameters a statement: 4 per row, so chunks of 20.
        const got: string[] = [];
        for (let i = 0; i < ids.length; i += 20) {
          const rows = await d
            .insert(S)
            .values(ids.slice(i, i + 20).map((userId) => ({ userId, kind: ANNOUNCE_KIND, refId: c.id, status: "sent" as const })))
            .onConflictDoNothing()
            .returning({ userId: S.userId });
          got.push(...rows.map((r) => r.userId));
        }
        return got;
      },
      async send(rs) {
        await sendEmailBatch(await Promise.all(rs.map(async (r) => ({ to: r.email, msg: await announcementFor(c, r.userId) }))));
      },
      async markFailed(ids) {
        for (let i = 0; i < ids.length; i += 90)
          await d
            .update(S)
            .set({ status: "failed" })
            .where(and(eq(S.kind, ANNOUNCE_KIND), eq(S.refId, c.id), sql`${S.userId} in (${sql.join(ids.slice(i, i + 90).map((x) => sql`${x}`), sql`, `)})`));
      },
    },
    limit,
  );
  return { challenge: c.slug, limit, ...result };
}

/**
 * Cron job: the first published challenge that has started, hasn't ended, and still has
 * players to email. One batch per run.
 */
export async function sendChallengeAnnouncements(now = Date.now()) {
  const live = await db()
    .select()
    .from(W)
    .where(and(eq(W.status, "published"), sql`${W.startsAt} <= ${now}`, sql`${W.endsAt} > ${now}`))
    .orderBy(W.startsAt);
  for (const c of live) {
    const counts = await emailCounts(c.id);
    if (counts.pending > 0) return sendAnnouncementBatch(c);
  }
  return { challenge: null, sent: 0 };
}

/** Sent, failed and still pending for one challenge (pending = eligible players with no row). */
export async function emailCounts(challengeId: string) {
  const [r] = await db().all<{ sent: number; failed: number; pending: number }>(sql`
    select
      (select count(*) from email_sends where kind = ${ANNOUNCE_KIND} and ref_id = ${challengeId} and status = 'sent') as sent,
      (select count(*) from email_sends where kind = ${ANNOUNCE_KIND} and ref_id = ${challengeId} and status = 'failed') as failed,
      (select count(*) from user u where u.email_verified = 1 and coalesce(json_extract(u.settings, '$.challengeEmail'), 1) != 0
        and not exists (select 1 from email_sends s where s.user_id = u.id and s.kind = ${ANNOUNCE_KIND} and s.ref_id = ${challengeId})) as pending`);
  return { sent: r?.sent ?? 0, failed: r?.failed ?? 0, pending: r?.pending ?? 0, sentToday: await sentToday(), perDay: CHALLENGE_EMAILS_PER_DAY, perRun: CHALLENGE_EMAILS_PER_RUN };
}

/**
 * The signed link's action: sets settings.challengeEmail to false (or back to true). Returns false
 * for a bad token or an unknown player. No session needed; the HMAC is the proof.
 */
export async function setChallengeEmailByToken(userId: string, token: string, on: boolean) {
  if (!(await verifyUnsubscribeToken(secret(), userId, token))) return false;
  const rows = await db()
    .update(U)
    .set({ settings: sql`json_set(coalesce(${U.settings}, '{}'), '$.challengeEmail', json(${on ? "true" : "false"}))` })
    .where(eq(U.id, userId))
    .returning({ id: U.id });
  return rows.length > 0;
}

/** "Send test email to me": not recorded, not counted against the daily budget's bookkeeping. */
export async function sendTestAnnouncement(c: Challenge, to: { id: string; email: string }) {
  const msg = await announcementFor(c, to.id);
  await sendEmail(to.email, { ...msg, subject: `[Test] ${msg.subject}` });
}
