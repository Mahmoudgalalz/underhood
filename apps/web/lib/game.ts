import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { schema, uuidv7 } from "@underhood/db";
import { missions } from "./content";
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
export function isUnlocked(missionId: string, best: Awaited<ReturnType<typeof progress>>) {
  const list = [...missions].sort((a, b) => a.sortOrder - b.sortOrder);
  const i = list.findIndex((m) => m.id === missionId);
  if (i < 0) return false;
  if (i === 0) return true;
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
