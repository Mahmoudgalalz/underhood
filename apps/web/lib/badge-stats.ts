import "server-only";
import { count, gt, sql } from "drizzle-orm";
import { schema } from "@underhood/db";
import { db } from "./env";

export interface BadgeStats {
  /** Players with at least one finished mission. */
  players: number;
  /** Share of players holding each badge, 0..100 with one decimal. */
  pct: Record<string, number>;
  day: string;
}

const DAY_SECONDS = 86_400;

/**
 * "Earned by 3.1% of players": one count per UTC day, cached at the edge with the Cache API. A miss
 * is two aggregate reads (user_badges grouped by the badge index, and the player count).
 */
export async function getBadgeStats(): Promise<BadgeStats> {
  const day = new Date().toISOString().slice(0, 10);
  const key = new Request(`https://badges.cache/stats/${day}`);
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return (await hit.json()) as BadgeStats;
  const stats = await load(day).catch((e) => {
    console.error("badge stats failed", e);
    return { players: 0, pct: {}, day } satisfies BadgeStats;
  });
  const secondsLeft = DAY_SECONDS - Math.floor((Date.now() / 1000) % DAY_SECONDS);
  await cache
    ?.put(key, new Response(JSON.stringify(stats), { headers: { "content-type": "application/json", "cache-control": `public, max-age=${Math.max(60, secondsLeft)}` } }))
    .catch(() => {});
  return stats;
}

async function load(day: string): Promise<BadgeStats> {
  const d = db();
  const [players, rows] = await d.batch([
    d.select({ n: count() }).from(schema.user).where(gt(schema.user.completedCount, 0)),
    d.select({ id: schema.userBadges.badgeId, n: sql<number>`count(*)` }).from(schema.userBadges).groupBy(schema.userBadges.badgeId),
  ]);
  const total = players[0]?.n ?? 0;
  const pct: Record<string, number> = {};
  for (const r of rows) pct[r.id] = total ? Math.min(100, Math.round((Number(r.n) / total) * 1000) / 10) : 0;
  return { players: total, pct, day };
}

/** "Earned by 3.1% of players", or null before there's anyone to compare with. */
export function rarityLine(stats: BadgeStats, id: string): string | null {
  if (stats.players < 20) return null;
  const p = stats.pct[id] ?? 0;
  if (p === 0) return null;
  return `Earned by ${p < 0.1 ? "under 0.1" : p}% of players`;
}
