import "server-only";
import { and, eq, isNotNull } from "drizzle-orm";
import { schema } from "@underhood/db";
import { districts, licenses, missions } from "@underhood/content";
import { levelInfo, type LevelInfo } from "@underhood/game";
import { avatarImageOf, avatarSeedOf } from "./avatar";
import { getMission } from "./content";
import { db } from "./env";

export interface Profile {
  handle: string;
  /** GitHub photo, or null for the generated avatar (lib/avatar.ts avatarImageOf). */
  avatarImage: string | null;
  /** Generated avatar seed (lib/avatar.ts). */
  avatarSeed: string;
  /** Public GitHub details, unless the player turned them off (settings.showGithub). */
  github: { login: string; name: string | null; bio: string | null; location: string | null; blog: string | null } | null;
  rank: string;
  xp: number;
  joined: string;
  licenses: { id: string; name: string; state: "locked" | "earned" | "delegated" }[];
  missions: { id: string; title: string; status: "passed" | "mastered" | "failed" | null; postmortem: boolean }[];
  reviews: { total: number; correct: number };
  level: LevelInfo;
  /** Earned badges, oldest first. */
  badges: { id: string; earnedAt: string }[];
  certificates: { id: string; districtId: string; districtName: string; scoreBand: "pass" | "merit" | "distinction"; issuedAt: string; revoked: boolean }[];
}

/** One D1 read per cache miss, cached at the edge for 5 minutes with the Cache API. */
export async function getProfile(handle: string): Promise<Profile | null> {
  const key = new Request(`https://profile.cache/u/${encodeURIComponent(handle)}`);
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const hit = await cache?.match(key);
  if (hit) return (await hit.json()) as Profile | null;
  const p = await load(handle);
  await cache?.put(key, new Response(JSON.stringify(p), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } }));
  return p;
}

async function load(handle: string): Promise<Profile | null> {
  const d = db();
  const u = await d.query.user.findFirst({ where: eq(schema.user.handle, handle), columns: { id: true, handle: true, image: true, avatarSeed: true, settings: true, github: true, rank: true, xp: true, createdAt: true } });
  if (!u) return null;
  const [rows, lic, badgeRows, certs] = await Promise.all([
    d
      .select({ missionId: schema.attempts.missionId, status: schema.attempts.status, postmortem: schema.attempts.postmortem, verdict: schema.attempts.verdict, variant: schema.attempts.patchVariantId })
      .from(schema.attempts)
      .where(and(eq(schema.attempts.userId, u.id), isNotNull(schema.attempts.completedAt))),
    d.select().from(schema.userLicenses).where(eq(schema.userLicenses.userId, u.id)),
    d.select({ id: schema.userBadges.badgeId, earnedAt: schema.userBadges.earnedAt }).from(schema.userBadges).where(eq(schema.userBadges.userId, u.id)),
    d
      .select({ id: schema.certificates.id, districtId: schema.certificates.districtId, scoreBand: schema.certificates.scoreBand, issuedAt: schema.certificates.issuedAt, revokedAt: schema.certificates.revokedAt })
      .from(schema.certificates)
      .where(eq(schema.certificates.userId, u.id)),
  ]);
  const rank = { mastered: 3, passed: 2, failed: 1, in_progress: 0 } as const;
  const best = new Map<string, { status: "passed" | "mastered" | "failed"; postmortem: boolean }>();
  let total = 0;
  let correct = 0;
  for (const r of rows) {
    const cur = best.get(r.missionId);
    const status = r.status === "in_progress" ? "failed" : r.status;
    if (!cur || rank[status] > rank[cur.status]) best.set(r.missionId, { status, postmortem: r.postmortem || !!cur?.postmortem });
    else if (r.postmortem) cur.postmortem = true;
    if (r.verdict && r.variant) {
      const flawed = (getMission(r.missionId)?.patchVariants.find((v) => v.id === r.variant)?.flaws.length ?? 0) > 0;
      total++;
      if ((r.verdict === "reject") === flawed) correct++;
    }
  }
  const owned = new Map(lic.map((l) => [l.licenseId, l.state]));
  return {
    handle: u.handle!,
    avatarImage: avatarImageOf(u),
    avatarSeed: avatarSeedOf(u),
    github: u.github && u.settings?.showGithub !== false ? { login: u.github.login, name: u.github.name, bio: u.github.bio, location: u.github.location, blog: u.github.blog } : null,
    rank: u.rank,
    xp: u.xp,
    joined: new Date(u.createdAt).toISOString(),
    licenses: licenses.map((l) => ({ id: l.id, name: l.name, state: owned.get(l.id) ?? "locked" })),
    missions: [...missions].sort((a, b) => a.order - b.order).map((m) => ({ id: m.id, title: m.title, status: best.get(m.id)?.status ?? null, postmortem: best.get(m.id)?.postmortem ?? false })),
    reviews: { total, correct },
    level: levelInfo(u.xp, u.rank),
    badges: badgeRows.sort((a, b) => +a.earnedAt - +b.earnedAt).map((b) => ({ id: b.id, earnedAt: new Date(b.earnedAt).toISOString() })),
    certificates: certs.map((c) => ({
      id: c.id,
      districtId: c.districtId,
      districtName: districts.find((x) => x.id === c.districtId)?.name ?? c.districtId,
      scoreBand: c.scoreBand,
      issuedAt: new Date(c.issuedAt).toISOString(),
      revoked: !!c.revokedAt,
    })),
  };
}

/** Called after a completion so the owner sees changes right away. */
export async function purgeProfile(handle: string | null | undefined) {
  if (!handle) return;
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  await cache?.delete(new Request(`https://profile.cache/u/${encodeURIComponent(handle)}`));
}
