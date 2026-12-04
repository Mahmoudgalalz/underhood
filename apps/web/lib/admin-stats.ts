import "server-only";
import { sql } from "drizzle-orm";
import { addDays, dayKey, isoWeek } from "@underhood/game";
import { districts, missions } from "./content";
import { db } from "./env";

const DAY = 86_400_000;

/**
 * Everything the /admin dashboard shows, from D1 with aggregate SQL: about a dozen small
 * queries in parallel, each over an index or a bounded window. No per-row work in JS beyond
 * filling empty days and ordering missions by city order.
 */
export async function adminStats(now = new Date()) {
  const d = db();
  const today0 = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const since = today0 - 29 * DAY;
  const week0 = today0 - 6 * DAY;
  const today = dayKey(now);
  const weekAgoKey = addDays(today, -6);
  const week = isoWeek(now);

  const activity = sql`
    select user_id, created_at as t from attempts where created_at >= ${since}
    union all select user_id, created_at from daily_results where created_at >= ${since}
    union all select user_id, started_at from gauntlet_runs where started_at >= ${since}
    union all select user_id, started_at from exam_attempts where started_at >= ${since}
    union all select user_id, updated_at from challenge_entries where updated_at >= ${since}`;

  const [signups, totals, dau, wau, funnel, medians, ai, incidents, daily, gauntlet, reports, waitlist, districtWaitlist, challenges] = await Promise.all([
    d.all<{ i: number; n: number }>(sql`select cast((created_at - ${since}) / ${DAY} as integer) as i, count(*) as n from user where created_at >= ${since} group by i`),
    d.all<{ players: number; verified: number; new7: number; admins: number }>(
      sql`select count(*) as players, coalesce(sum(email_verified), 0) as verified, coalesce(sum(created_at >= ${week0}), 0) as new7, coalesce(sum(role = 'admin'), 0) as admins from user`,
    ),
    d.all<{ i: number; n: number }>(sql`select cast((t - ${since}) / ${DAY} as integer) as i, count(distinct user_id) as n from (${activity}) group by i`),
    d.all<{ wau: number; mau: number }>(sql`select count(distinct case when t >= ${week0} then user_id end) as wau, count(distinct user_id) as mau from (${activity})`),
    d.all<{ mission_id: string; started: number; passed: number; mastered: number }>(sql`
      select mission_id, count(distinct user_id) as started,
        count(distinct case when status in ('passed', 'mastered') then user_id end) as passed,
        count(distinct case when status = 'mastered' then user_id end) as mastered
      from attempts group by mission_id`),
    // Median of each player's best finished total, per mission (window functions, no JS sort).
    d.all<{ mission_id: string; median: number }>(sql`
      with best as (
        select mission_id, user_id, max(total_score) as s from attempts
        where phase = 'done' and total_score is not null group by mission_id, user_id
      ), r as (
        select mission_id, s, row_number() over (partition by mission_id order by s) as rn, count(*) over (partition by mission_id) as c from best
      )
      select mission_id, avg(s) as median from r where rn in ((c + 1) / 2, (c + 2) / 2) group by mission_id`),
    d.all<{ users: number; calls: number }>(sql`select count(*) as users, coalesce(sum(ai_calls), 0) as calls from user where ai_day = ${today} and ai_calls > 0`),
    d.all<{ status: string; n: number; week: number }>(sql`
      select status, count(*) as n, coalesce(sum(coalesce(resolved_at, fired_at) >= ${week0}), 0) as week from consequences group by status`),
    d.all<{ today: number; week: number; players: number; correct: number }>(sql`
      select coalesce(sum(day = ${today}), 0) as today, count(*) as week, count(distinct user_id) as players, coalesce(sum(correct), 0) as correct
      from daily_results where day >= ${weekAgoKey}`),
    d.all<{ runs: number; players: number; finished: number; best: number | null }>(sql`
      select count(*) as runs, count(distinct user_id) as players, count(finished_at) as finished, max(correct) as best from gauntlet_runs where week = ${week}`),
    d.all<{ id: string; page: string; text: string; created_at: number; handle: string | null; attempt_id: string | null }>(sql`
      select r.id, r.page, r.text, r.created_at, u.handle, r.attempt_id from reports r left join user u on u.id = r.user_id order by r.created_at desc limit 50`),
    d.all<{ team_size: string | null; n: number }>(sql`select team_size, count(*) as n from waitlist group by team_size order by n desc`),
    d.all<{ district_id: string; n: number }>(sql`select district_id, count(*) as n from district_waitlist group by district_id`),
    d.all<{ id: string; slug: string; title: string; kind: string; status: string; starts_at: number; ends_at: number; entries: number; runs: number; emails: number }>(sql`
      select w.id, w.slug, w.title, w.kind, w.status, w.starts_at, w.ends_at,
        (select count(*) from challenge_entries e where e.challenge_id = w.id and e.time_ms is not null) as entries,
        (select coalesce(sum(attempts), 0) from challenge_entries e where e.challenge_id = w.id) as runs,
        (select count(*) from email_sends s where s.kind = 'challenge-announce' and s.ref_id = w.id and s.status = 'sent') as emails
      from weekly_challenges w where w.status != 'draft' order by w.starts_at desc limit 8`),
  ]);

  const label = (i: number) => new Date(since + i * DAY).toISOString().slice(5, 10);
  const series = (rows: { i: number; n: number }[]) => {
    const by = new Map(rows.map((r) => [r.i, r.n]));
    return Array.from({ length: 30 }, (_, i) => ({ label: label(i), value: by.get(i) ?? 0 }));
  };

  const f = new Map(funnel.map((r) => [r.mission_id, r]));
  const m = new Map(medians.map((r) => [r.mission_id, r.median]));
  const funnelByDistrict = [...districts]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .filter((dd) => dd.isOpen)
    .map((dd) => ({
      id: dd.id,
      name: dd.name,
      missions: missions
        .filter((x) => x.district === dd.id)
        .sort((a, b) => a.order - b.order)
        .map((x) => ({
          id: x.id,
          order: x.order,
          title: x.title,
          started: f.get(x.id)?.started ?? 0,
          passed: f.get(x.id)?.passed ?? 0,
          mastered: f.get(x.id)?.mastered ?? 0,
          median: m.has(x.id) ? Math.round(m.get(x.id)!) : null,
        })),
    }));

  const inc = Object.fromEntries(incidents.map((r) => [r.status, r])) as Record<string, { n: number; week: number } | undefined>;
  const dauSeries = series(dau);
  const t = totals[0]!;
  return {
    generatedAt: now.toISOString(),
    players: { total: t.players, verified: t.verified, new7: t.new7, admins: t.admins },
    signups: series(signups),
    dau: dauSeries,
    active: { today: dauSeries[29]?.value ?? 0, wau: wau[0]?.wau ?? 0, mau: wau[0]?.mau ?? 0 },
    funnel: funnelByDistrict,
    ai: { users: ai[0]?.users ?? 0, calls: ai[0]?.calls ?? 0 },
    incidents: {
      scheduled: inc.scheduled?.n ?? 0,
      fired: (inc.fired?.n ?? 0) + (inc.traced?.n ?? 0) + (inc.missed?.n ?? 0),
      waiting: inc.fired?.n ?? 0,
      traced: inc.traced?.n ?? 0,
      missed: inc.missed?.n ?? 0,
      tracedWeek: inc.traced?.week ?? 0,
    },
    daily: daily[0] ?? { today: 0, week: 0, players: 0, correct: 0 },
    gauntlet: { week: week % 100, ...(gauntlet[0] ?? { runs: 0, players: 0, finished: 0, best: null }) },
    reports,
    waitlist,
    districtWaitlist: districtWaitlist.map((r) => ({ ...r, name: districts.find((x) => x.id === r.district_id)?.name ?? r.district_id })),
    challenges,
  };
}
export type AdminStats = Awaited<ReturnType<typeof adminStats>>;
