import "server-only";
import { and, desc, eq, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { schema, uuidv7 } from "@underhood/db";
import { normalizeBreakdown, settle, type MissStats, type Part, type ReviewInput } from "@underhood/game";
import { flaws, getFlaw, getMission, missions } from "./content";
import { db } from "./env";
import { error } from "./http";
import type { SessionUser } from "./session";

export type AttemptRow = typeof schema.attempts.$inferSelect;
const A = schema.attempts;

/** Loads an attempt the user owns, or returns a 404 Response. */
export async function ownAttempt(user: SessionUser, id: string): Promise<AttemptRow | Response> {
  const row = await db().query.attempts.findFirst({ where: and(eq(A.id, id), eq(A.userId, user.id)) });
  return row ?? error(404, "not_found", "No such attempt.");
}

export function inPhase(a: AttemptRow, ...phases: AttemptRow["phase"][]): Response | null {
  return phases.includes(a.phase) ? null : error(409, "wrong_phase", `This attempt is in the ${a.phase} phase.`);
}

/** Best completed status per mission, for unlocks and the city. */
export async function progress(userId: string) {
  const rows = await db()
    .select({ missionId: A.missionId, status: A.status, total: A.totalScore, postmortem: A.postmortem, id: A.id })
    .from(A)
    .where(eq(A.userId, userId))
    .orderBy(desc(A.createdAt));
  const rankOf = { mastered: 3, passed: 2, failed: 1, in_progress: 0 } as const;
  const best = new Map<string, { status: AttemptRow["status"]; total: number | null; postmortem: boolean; inProgressId?: string }>();
  for (const r of rows) {
    const cur = best.get(r.missionId);
    const inProgressId = r.status === "in_progress" ? (cur?.inProgressId ?? r.id) : cur?.inProgressId;
    if (!cur || rankOf[r.status] > rankOf[cur.status]) best.set(r.missionId, { status: r.status, total: r.total, postmortem: r.postmortem || !!cur?.postmortem, inProgressId });
    else best.set(r.missionId, { ...cur, postmortem: cur.postmortem || r.postmortem, inProgressId });
  }
  return best;
}

/** SPEC-GAP: missions unlock in order; mission N needs mission N-1 passed. */
/**
 * Missions are one street through the city: The Core, then The Loop, then The Harbor (content
 * order). A mission opens when the one before it is passed, across district lines. A mission the
 * player already has an attempt on stays open, so progress made before a district was added in
 * front of it isn't taken away.
 */
export function isUnlocked(missionId: string, best: Awaited<ReturnType<typeof progress>>) {
  const list = [...missions].sort((a, b) => a.order - b.order);
  const i = list.findIndex((m) => m.id === missionId);
  if (i < 0) return false;
  if (i === 0 || best.has(missionId)) return true;
  const prev = best.get(list[i - 1]!.id)?.status;
  return prev === "passed" || prev === "mastered";
}

export async function pendingIncidents(userId: string) {
  return db()
    .select({ id: schema.consequences.id, attemptId: schema.consequences.attemptId, firedAt: schema.consequences.firedAt, missionId: A.missionId })
    .from(schema.consequences)
    .innerJoin(A, eq(A.id, schema.consequences.attemptId))
    .where(and(eq(schema.consequences.userId, userId), eq(schema.consequences.status, "fired")));
}

export async function licensesOf(userId: string) {
  return db().select().from(schema.userLicenses).where(eq(schema.userLicenses.userId, userId));
}

export { uuidv7, sql, inArray };

/**
 * What ships is what fires: if the hidden detectors failed on the deployed code, the first such
 * flaw schedules one delayed consequence, after that flaw's delay in completed missions. That
 * covers an approved flawed patch, and a rejected one shipped without the fix. SPEC-GAP: every
 * completed shift counts toward the delay, including a failed one. Returns the insert for the
 * caller's batch, or null.
 */
export function scheduleConsequence(userId: string, attemptId: string, shippedFlaws: string[], completedAfter: number) {
  const flawId = shippedFlaws[0];
  if (!flawId) return null;
  const delay = flaws.find((f) => f.id === flawId)?.defaultDelayMissions ?? 2;
  return db().insert(schema.consequences).values({ id: uuidv7(), userId, attemptId, flawId, fireAfterCompletions: completedAfter + delay });
}

/** Variant ids this player has been served for a mission, across runs and re-briefs. */
export async function seenVariants(userId: string, missionId: string) {
  const rows = await db()
    .select({ v: A.patchVariantId, history: A.history })
    .from(A)
    .where(and(eq(A.userId, userId), eq(A.missionId, missionId)));
  return new Set(rows.flatMap((r) => [r.v, ...(r.history ?? []).map((h) => h.variantId)]).filter(Boolean) as string[]);
}

/** The scored review of an attempt: the first patch's, if the player re-briefed. */
export function scoredReview(a: Pick<AttemptRow, "patchVariantId" | "answers" | "history" | "briefScore">) {
  const first = a.history?.[0];
  if (first) return { variantId: first.variantId, review: (first.review ?? null) as ReviewInput | null, briefScore: first.briefScore };
  const review = ((a.answers as { review?: ReviewInput }[] | null)?.[0]?.review ?? null) as ReviewInput | null;
  return { variantId: a.patchVariantId, review, briefScore: a.briefScore };
}

/**
 * Adaptive Echo: per flaw category, how often this player let it through (approved it, or
 * rejected with the wrong category) on completed runs.
 */
export async function missStats(userId: string): Promise<MissStats> {
  const rows = await db()
    .select({ missionId: A.missionId, v: A.patchVariantId, answers: A.answers, history: A.history, briefScore: A.briefScore })
    .from(A)
    .where(and(eq(A.userId, userId), isNotNull(A.completedAt), isNotNull(A.patchVariantId)));
  const out: MissStats = {};
  for (const r of rows) {
    const { variantId, review } = scoredReview({ patchVariantId: r.v, answers: r.answers, history: r.history, briefScore: r.briefScore });
    const v = getMission(r.missionId)?.patchVariants.find((x) => x.id === variantId);
    if (!v || !review) continue;
    const cats = new Set(v.flaws.map((id) => getFlaw(id)?.category).filter(Boolean) as string[]);
    for (const c of cats) if (review.verdict === "approve" || review.category !== c) out[c] = (out[c] ?? 0) + 1;
  }
  return out;
}

/**
 * Consequences due at this completion count: fire them, and settle the pending parts of the
 * attempts they came from (an approval that was wrong loses its provisional review points).
 * Returns the writes for the caller's batch and the XP lost.
 */
export async function fireDue(userId: string, completed: number, now: Date) {
  const C = schema.consequences;
  const due = await db()
    .select({ id: C.id, attemptId: C.attemptId })
    .from(C)
    .where(and(eq(C.userId, userId), eq(C.status, "scheduled"), lte(C.fireAfterCompletions, completed)));
  const writes: any[] = [];
  let xpLost = 0;
  if (!due.length) return { writes, xpLost, fired: [] as string[] };
  const rows = await db().select().from(A).where(inArray(A.id, due.map((d) => d.attemptId)));
  for (const a of rows) {
    const m = getMission(a.missionId);
    const b = m ? normalizeBreakdown(a.breakdown, m.type) : null;
    if (!b?.pending.length) continue;
    const settleParts = (a.breakdown as { settle?: Partial<Record<Part, number>> } | null)?.settle ?? {};
    const s = settle(b, settleParts);
    xpLost += s.lost;
    writes.push(db().update(A).set({ breakdown: { ...(a.breakdown as object), ...s.breakdown, settle: undefined, settledLost: s.lost }, status: s.breakdown.status, totalScore: s.breakdown.total }).where(eq(A.id, a.id)));
  }
  writes.push(db().update(C).set({ status: "fired", firedAt: now }).where(inArray(C.id, due.map((d) => d.id))));
  return { writes, xpLost, fired: due.map((d) => d.id) };
}

/** A stored breakdown as the client may see it: the hidden settle values removed. */
export function clientBreakdown(raw: unknown) {
  if (!raw || typeof raw !== "object") return raw ?? null;
  const { settle: _s, ...rest } = raw as Record<string, unknown>;
  return rest;
}
