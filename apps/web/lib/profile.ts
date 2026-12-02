import "server-only";
import { and, eq, isNotNull } from "drizzle-orm";
import { schema } from "@underhood/db";
import { licenses, missions } from "@underhood/content";
import { getMission } from "./content";
import { db } from "./env";

export interface Profile {
  handle: string;
  image: string | null;
  rank: string;
  xp: number;
  joined: string;
  licenses: { id: string; name: string; state: "locked" | "earned" | "delegated" }[];
  missions: { id: string; title: string; status: "passed" | "mastered" | "failed" | null; postmortem: boolean }[];
  reviews: { total: number; correct: number };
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
  const u = await d.query.user.findFirst({ where: eq(schema.user.handle, handle), columns: { id: true, handle: true, image: true, rank: true, xp: true, createdAt: true } });
  if (!u) return null;
  const [rows, lic] = await Promise.all([
    d
      .select({ missionId: schema.attempts.missionId, status: schema.attempts.status, postmortem: schema.attempts.postmortem, verdict: schema.attempts.verdict, variant: schema.attempts.patchVariantId })
      .from(schema.attempts)
      .where(and(eq(schema.attempts.userId, u.id), isNotNull(schema.attempts.completedAt))),
    d.select().from(schema.userLicenses).where(eq(schema.userLicenses.userId, u.id)),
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
    image: u.image,
    rank: u.rank,
    xp: u.xp,
    joined: new Date(u.createdAt).toISOString(),
    licenses: licenses.map((l) => ({ id: l.id, name: l.name, state: owned.get(l.id) ?? "locked" })),
    missions: [...missions].sort((a, b) => a.sortOrder - b.sortOrder).map((m) => ({ id: m.id, title: m.title, status: best.get(m.id)?.status ?? null, postmortem: best.get(m.id)?.postmortem ?? false })),
    reviews: { total, correct },
  };
}

/** Called after a completion so the owner sees changes right away. */
export async function purgeProfile(handle: string | null | undefined) {
  if (!handle) return;
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  await cache?.delete(new Request(`https://profile.cache/u/${encodeURIComponent(handle)}`));
}
