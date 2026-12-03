import "server-only";
import { and, desc, eq, isNotNull, lt } from "drizzle-orm";
import { schema } from "@underhood/db";
import { getFlaw, getMission } from "./content";
import { db } from "./env";

/**
 * On-call week (plan idea 11): once a week, one past flaw from the player's own missions comes
 * back as a short trace. The challenge is a pure function of (player, ISO week, attempts finished
 * before the week began), so GET and POST rebuild the same one without storing anything, and the
 * answer never leaves the server until the player has picked.
 */
const A = schema.attempts;
const CANDIDATES = 4;
const POOL = 40;

/** ISO week as YYYYWW, and the Monday 00:00 UTC it starts on. */
export function isoWeek(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  const start = new Date(d);
  start.setUTCDate(d.getUTCDate() - day + 1);
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const year = d.getUTCFullYear();
  const week = Math.ceil(((+d - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
  return { week: year * 100 + week, start };
}

/** FNV-1a: a stable small hash for seeding the pick. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export interface OnCallChallenge {
  week: number;
  symptom: string;
  answerId: string;
  flawId: string;
  candidates: { attemptId: string; missionId: string; title: string; completedAt: Date | null; before: Record<string, string>; after: Record<string, string> }[];
}

export async function onCallChallenge(userId: string, now = new Date()): Promise<OnCallChallenge | null> {
  const { week, start } = isoWeek(now);
  const rows = await db()
    .select({ id: A.id, missionId: A.missionId, variant: A.patchVariantId, verdict: A.verdict, completedAt: A.completedAt })
    .from(A)
    .where(and(eq(A.userId, userId), isNotNull(A.completedAt), isNotNull(A.patchVariantId), lt(A.completedAt, start)))
    .orderBy(desc(A.completedAt))
    .limit(POOL);
  const withFlaw = rows.map((r) => {
    const m = getMission(r.missionId);
    const v = m?.patchVariants.find((x) => x.id === r.variant);
    const flaw = v?.flaws[0] ? getFlaw(v.flaws[0]) : undefined;
    return { ...r, m, v, flaw: flaw?.incident ? flaw : undefined };
  });
  // Prefer flaws the player approved (the ones that got past them); else one they caught.
  const approved = withFlaw.filter((r) => r.flaw && r.verdict === "approve");
  const pool = approved.length ? approved : withFlaw.filter((r) => r.flaw);
  if (!pool.length) return null;
  const seed = hash(`${userId}:${week}`);
  const pick = pool[seed % pool.length]!;
  // Decoys: shipped patches from other missions, approved first, never one with the same flaw.
  const seen = new Set([pick.missionId]);
  const decoys = [];
  for (const r of [...withFlaw.filter((x) => x.verdict === "approve"), ...withFlaw]) {
    if (decoys.length >= CANDIDATES - 1) break;
    if (!r.m || !r.v || seen.has(r.missionId) || r.v.flaws.includes(pick.flaw!.id)) continue;
    seen.add(r.missionId);
    decoys.push(r);
  }
  if (!decoys.length) return null;
  const list = [pick, ...decoys].sort((a, b) => hash(`${seed}:${a.id}`) - hash(`${seed}:${b.id}`));
  return {
    week,
    symptom: pick.flaw!.incident!,
    answerId: pick.id,
    flawId: pick.flaw!.id,
    candidates: list.map((r) => ({ attemptId: r.id, missionId: r.missionId, title: r.m!.title, completedAt: r.completedAt, before: r.m!.starterFiles, after: r.v!.files })),
  };
}
