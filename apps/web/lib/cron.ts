import "server-only";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { schema } from "@underhood/db";
import { getFlaw } from "./content";
import { incidentEmail, onCallEmail, sendEmail } from "./email";
import { cf, db } from "./env";
import { isoWeek, onCallChallenge } from "./oncall";
import { sendChallengeAnnouncements } from "./challenge-email";

/**
 * Scheduled jobs, run by the Workers Cron Triggers in wrangler.jsonc through custom-worker.ts,
 * which calls /api/cron/<job>. Each run is batch-limited so it stays inside the Free plan (10 ms
 * CPU, 50 subrequests) and Resend's free cap (100 emails a day, shared with magic links):
 *   incidents: hourly, at most INCIDENTS_PER_RUN  -> at most 48 a day
 *   oncall:    daily, at most ONCALL_PER_RUN, each player at most once per ISO week
 *   challenges: hourly (same trigger as incidents), CHALLENGE_EMAILS_PER_RUN a run and
 *              CHALLENGE_EMAILS_PER_DAY a day (lib/challenge-email.ts)
 * Raise both once Resend is on a paid plan (docs/LAUNCH.md).
 */
export const INCIDENTS_PER_RUN = 2;
export const ONCALL_PER_RUN = 15;
const DAY = 86_400_000;

const C = schema.consequences;
const U = schema.user;

/** Fired incidents, not yet emailed, whose player opted in. Older than 7 days are skipped (no backlog blasts on opt-in). */
export async function sendIncidentEmails() {
  const d = db();
  const rows = await d
    .select({ id: C.id, flawId: C.flawId, email: U.email })
    .from(C)
    .innerJoin(U, eq(U.id, C.userId))
    .where(and(eq(C.status, "fired"), isNull(C.notifiedAt), gt(C.firedAt, new Date(Date.now() - 7 * DAY)), sql`json_extract(${U.settings}, '$.incidentEmail') = 1`))
    .limit(INCIDENTS_PER_RUN);
  const app = cf().APP_URL;
  const sent = await Promise.allSettled(
    rows.map(async (r) => {
      await sendEmail(r.email, incidentEmail(app, r.id, getFlaw(r.flawId)?.incident ?? "Something you approved failed in production."));
      return r.id;
    }),
  );
  const ids = sent.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  if (ids.length) await d.update(C).set({ notifiedAt: new Date() }).where(inArray(C.id, ids));
  return { candidates: rows.length, sent: ids.length };
}

/** The weekly on-call digest: opted-in players active in the last 30 days, once per ISO week. */
export async function sendOnCallDigest() {
  const d = db();
  const { week } = isoWeek();
  const since = Date.now() - 30 * DAY;
  const users = await d
    .select({ id: U.id, email: U.email })
    .from(U)
    .where(
      and(
        sql`json_extract(${U.settings}, '$.onCallEmail') = 1`,
        sql`coalesce(json_extract(${U.settings}, '$.onCallSent'), 0) < ${week}`,
        sql`exists (select 1 from attempts a where a.user_id = ${U.id} and a.created_at > ${since})`,
      ),
    )
    .limit(ONCALL_PER_RUN);
  const app = cf().APP_URL;
  const done = await Promise.allSettled(
    users.map(async (u) => {
      const c = await onCallChallenge(u.id);
      // Nothing to trace yet: mark the week done anyway so the player isn't re-checked every day.
      if (c) await sendEmail(u.email, onCallEmail(app, c.symptom));
      return { id: u.id, sent: !!c };
    }),
  );
  const ok = done.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  if (ok.length)
    await d
      .update(U)
      .set({ settings: sql`json_set(coalesce(${U.settings}, '{}'), '$.onCallSent', ${week})` })
      .where(inArray(U.id, ok.map((x) => x.id)));
  return { candidates: users.length, sent: ok.filter((x) => x.sent).length, week };
}

/** Weekly challenge announcements run on the hourly trigger too (custom-worker.ts), after incidents. */
export const JOBS = { incidents: sendIncidentEmails, oncall: sendOnCallDigest, challenges: () => sendChallengeAnnouncements() } as const;
export type Job = keyof typeof JOBS;
