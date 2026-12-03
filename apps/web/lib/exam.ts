import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { schema } from "@underhood/db";
import { buildExam, EXAM, publicPaper, type ExamAnswers, type ExamResult } from "@underhood/game";
import { districts, flaws, licenses, missionContent } from "./content";
import { db } from "./env";
import { licensesOf } from "./game";
import { error } from "./http";
import type { SessionUser } from "./session";

export type ExamRow = typeof schema.examAttempts.$inferSelect;
/** What `exam_attempts.answers` holds once submitted. */
export type ExamRecord = { answers: ExamAnswers | null; result: ExamResult; late?: boolean; certificateId?: string };

const content = { missions: missionContent, flaws };
const E = schema.examAttempts;

/** Districts with a certification exam: open ones whose licenses are authored. */
export const examDistrict = (id: string) => (districts.some((d) => d.id === id && d.isOpen) && licenses.some((l) => l.district === id) ? id : null);

export const deadlineOf = (row: ExamRow) => row.startedAt.getTime() + EXAM.durationMs;
export const nextAttemptOf = (row: ExamRow) => row.startedAt.getTime() + EXAM.retakeMs;
/** Past the deadline plus grace, an unsubmitted attempt can't be submitted any more. */
export const isOpen = (row: ExamRow, now = Date.now()) => !row.submittedAt && now <= deadlineOf(row) + EXAM.graceMs;

export const paperFor = (row: ExamRow) => buildExam(row.seed, content, row.districtId);
export const publicPaperFor = (row: ExamRow) => publicPaper(paperFor(row), content);
export { content as examContent };

/**
 * Eligibility: every license of the district held (any state), no valid certificate yet, and no
 * attempt started in the last 7 days. An attempt that's still open is returned to resume.
 */
export async function examStatus(user: SessionUser, districtId: string) {
  const required = licenses.filter((l) => l.district === districtId);
  const [owned, last, cert] = await Promise.all([
    licensesOf(user.id),
    db().query.examAttempts.findFirst({ where: and(eq(E.userId, user.id), eq(E.districtId, districtId)), orderBy: desc(E.startedAt) }),
    db().query.certificates.findFirst({
      where: and(eq(schema.certificates.userId, user.id), eq(schema.certificates.districtId, districtId), isNull(schema.certificates.revokedAt)),
    }),
  ]);
  const held = new Set(owned.map((l) => l.licenseId));
  const now = Date.now();
  const open = last && isOpen(last, now) ? last : null;
  const next = last ? nextAttemptOf(last) : 0;
  const licensesOk = required.every((l) => held.has(l.id));
  const record = last?.submittedAt ? (last.answers as ExamRecord | null) : null;
  return {
    districtId,
    licenses: required.map((l) => ({ id: l.id, name: l.name, held: held.has(l.id) })),
    licensesOk,
    certificate: cert ? { id: cert.id, band: cert.scoreBand, score: cert.score, issuedAt: cert.issuedAt.toISOString() } : null,
    inProgress: open ? { id: open.id, deadline: new Date(deadlineOf(open)).toISOString() } : null,
    last: last ? { id: last.id, submitted: !!last.submittedAt, score: last.score, passed: last.passed, band: record?.result.band ?? null } : null,
    nextAttemptAt: next > now ? new Date(next).toISOString() : null,
    eligible: licensesOk && !cert && !open && next <= now,
    durationMinutes: EXAM.durationMs / 60_000,
    passAt: EXAM.passAt,
  };
}

/** Loads an exam attempt the user owns, or a 404 Response. */
export async function ownExam(user: SessionUser, id: string): Promise<ExamRow | Response> {
  const row = await db().query.examAttempts.findFirst({ where: and(eq(E.id, id), eq(E.userId, user.id)) });
  return row ?? error(404, "not_found", "No such exam.");
}

/** A random server-side seed. The browser never sees it. */
export function examSeed() {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
