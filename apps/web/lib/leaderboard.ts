import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { levelInfo } from "@underhood/game";
import { avatarImageOf, avatarSeedOf } from "./avatar";
import { districts, missions } from "./content";
import { db } from "./env";
import { isoWeek } from "./oncall";
import type { SessionUser } from "./session";

/**
 * Leaderboards. Three boards, each one aggregate query for the top 50 plus two small queries for
 * the caller's own row and place:
 *   all:      total XP (user.xp, walks user_xp_idx)
 *   week:     XP earned since Monday 00:00 UTC (sum of xp_events, xp_events_created_idx)
 *   district: missions passed in a district, then the sum of best scores on them
 * Public lists leave out players without a handle and players who turned leaderboards off.
 * Places use competition ranking: equal scores share a place (1, 2, 2, 4).
 */
export type BoardWindow = "all" | "week";
export const TOP = 50;

export interface BoardRow {
  /** 1-based place; null when the player has nothing to rank yet (score 0 or less). */
  place: number | null;
  handle: string | null;
  avatarSeed: string;
  /** GitHub photo, or null for the generated avatar (lib/avatar.ts avatarImageOf). */
  avatarImage: string | null;
  /** Level and the rank it maps to (for RankChip). */
  level: number;
  rank: string;
  /** Total XP. */
  xp: number;
  /** What the board ranks by: XP (all), XP this week (week), missions passed (district). */
  score: number;
  /** District boards: the sum of best scores, the tie-breaker. */
  points?: number;
}

export interface Board {
  window: BoardWindow;
  district: string | null;
  /** Week boards: Monday 00:00 UTC this week and next (ISO strings). */
  weekStart: string;
  resetsAt: string;
  rows: BoardRow[];
}

/** Districts that have missions: the ones a district board makes sense for. */
export const boardDistricts = () =>
  [...districts]
    .filter((d) => d.isOpen && missions.some((m) => m.district === d.id))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((d) => ({ id: d.id, name: d.name }));

type Raw = { id: string; handle: string | null; avatar_seed: string | null; image: string | null; avatar_source: string | null; xp: number; rank: string; score: number; points?: number | null };

const visible = sql`u.handle is not null and coalesce(json_extract(u.settings, '$.leaderboardHidden'), 0) = 0`;

function toRow(r: Raw, place: number | null): BoardRow {
  const l = levelInfo(Number(r.xp), r.rank);
  return {
    place,
    handle: r.handle,
    avatarSeed: avatarSeedOf({ id: r.id, avatarSeed: r.avatar_seed }),
    avatarImage: avatarImageOf({ image: r.image, settings: { avatarSource: r.avatar_source ?? undefined } }),
    level: l.level,
    rank: l.rank,
    xp: Number(r.xp),
    score: Number(r.score),
    ...(r.points !== undefined ? { points: Number(r.points ?? 0) } : {}),
  };
}

/** Competition ranking over rows already sorted best first. */
function placed(rows: Raw[], same: (a: Raw, b: Raw) => boolean): BoardRow[] {
  let place = 0;
  return rows.map((r, i) => {
    if (i === 0 || !same(rows[i - 1]!, r)) place = i + 1;
    return toRow(r, place);
  });
}

const districtMissions = (district: string) => {
  const ids = missions.filter((m) => m.district === district).map((m) => m.id);
  return ids.length ? sql.join(ids.map((id) => sql`${id}`), sql`, `) : sql`''`;
};

/** Per player: missions passed in the district and the sum of their best score on each. */
const districtAgg = (district: string, onlyUser?: string): SQL => sql`
  select user_id, count(*) as score, coalesce(sum(best), 0) as points from (
    select user_id, mission_id, max(coalesce(total_score, 0)) as best
    from attempts
    where mission_id in (${districtMissions(district)}) and status in ('passed', 'mastered')
      ${onlyUser ? sql`and user_id = ${onlyUser}` : sql``}
    group by user_id, mission_id
  ) group by user_id`;

const weekAgg = (since: number, onlyUser?: string): SQL => sql`
  select user_id, sum(amount) as score from xp_events
  where created_at >= ${since} ${onlyUser ? sql`and user_id = ${onlyUser}` : sql``}
  group by user_id`;

async function publicRows(window: BoardWindow, district: string | null, since: number): Promise<BoardRow[]> {
  const d = db();
  if (district) {
    const rows = await d.all<Raw>(sql`
      select u.id, u.handle, u.avatar_seed, u.image, json_extract(u.settings, '$.avatarSource') as avatar_source, u.xp, u.rank, a.score, a.points
      from (${districtAgg(district)}) a join user u on u.id = a.user_id
      where a.score > 0 and ${visible}
      order by a.score desc, a.points desc, u.created_at asc
      limit ${TOP}`);
    return placed(rows, (a, b) => a.score === b.score && a.points === b.points);
  }
  if (window === "week") {
    const rows = await d.all<Raw>(sql`
      select u.id, u.handle, u.avatar_seed, u.image, json_extract(u.settings, '$.avatarSource') as avatar_source, u.xp, u.rank, w.score
      from (${weekAgg(since)}) w join user u on u.id = w.user_id
      where w.score > 0 and ${visible}
      order by w.score desc, u.xp desc, u.created_at asc
      limit ${TOP}`);
    return placed(rows, (a, b) => a.score === b.score);
  }
  const rows = await d.all<Raw>(sql`
    select u.id, u.handle, u.avatar_seed, u.image, json_extract(u.settings, '$.avatarSource') as avatar_source, u.xp, u.rank, u.xp as score
    from user u
    where u.xp > 0 and ${visible}
    order by u.xp desc, u.created_at asc
    limit ${TOP}`);
  return placed(rows, (a, b) => a.score === b.score);
}

/** The public part, cached at the edge for a minute (Cache API; skipped where there is none). */
export async function getBoard(window: BoardWindow, district: string | null, now = new Date()): Promise<Board> {
  const { start } = isoWeek(now);
  const since = +start;
  const key = new Request(`https://leaderboard.cache/${district ? `d/${district}` : window}/${since}`);
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const hit = await cache?.match(key);
  if (hit) return (await hit.json()) as Board;
  const board: Board = {
    window,
    district,
    weekStart: start.toISOString(),
    resetsAt: new Date(since + 7 * 86_400_000).toISOString(),
    rows: await publicRows(window, district, since),
  };
  await cache?.put(key, new Response(JSON.stringify(board), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60" } }));
  return board;
}

/**
 * The caller's own row and place, never cached. Hidden players get the place they would have
 * among visible players. Two indexed reads: their score, then how many visible players beat it.
 */
export async function myRow(user: SessionUser, window: BoardWindow, district: string | null, now = new Date()): Promise<BoardRow & { hidden: boolean }> {
  const d = db();
  const since = +isoWeek(now).start;
  const base: Raw = { id: user.id, handle: user.handle, avatar_seed: user.avatarSeed, image: user.image ?? null, avatar_source: user.settings?.avatarSource ?? null, xp: user.xp, rank: user.rank, score: user.xp };
  let above: SQL;
  if (district) {
    const [mine] = await d.all<{ score: number; points: number }>(districtAgg(district, user.id));
    base.score = Number(mine?.score ?? 0);
    base.points = Number(mine?.points ?? 0);
    above = sql`select count(*) as n from (${districtAgg(district)}) a join user u on u.id = a.user_id
      where ${visible} and u.id != ${user.id} and (a.score > ${base.score} or (a.score = ${base.score} and a.points > ${base.points}))`;
  } else if (window === "week") {
    const [mine] = await d.all<{ score: number }>(weekAgg(since, user.id));
    base.score = Number(mine?.score ?? 0);
    above = sql`select count(*) as n from (${weekAgg(since)}) w join user u on u.id = w.user_id
      where ${visible} and u.id != ${user.id} and w.score > ${base.score}`;
  } else {
    above = sql`select count(*) as n from user u where ${visible} and u.id != ${user.id} and u.xp > ${user.xp}`;
  }
  let place: number | null = null;
  if (base.score > 0) {
    const [row] = await d.all<{ n: number }>(above);
    place = Number(row?.n ?? 0) + 1;
  }
  return { ...toRow(base, place), hidden: !!user.settings?.leaderboardHidden || !user.handle };
}
