import { and, eq, isNull } from "drizzle-orm";
import { schema } from "@underhood/db";
import { EXAM, type ExamResult } from "@underhood/game";
import { db } from "@/lib/env";
import { deadlineOf, isOpen, nextAttemptOf, ownExam, publicPaperFor, type ExamRecord } from "@/lib/exam";
import { json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const timeUp: ExamResult = {
  score: 0,
  passed: false,
  band: null,
  sections: {
    drills: { points: 0, max: EXAM.drillDifficulties.length * EXAM.drillPoints, correct: 0, total: EXAM.drillDifficulties.length },
    review: { points: 0, max: EXAM.reviewMax, verdictsCorrect: 0, categoriesCorrect: 0, linesCorrect: 0, total: EXAM.reviewCount },
    incident: { points: 0, max: EXAM.incidentPatch + EXAM.incidentCategory, patchRight: false, categoryRight: false },
  },
};

/**
 * An open attempt returns its paper and the server's deadline. A submitted one returns its result.
 * One that ran out of time without a submit is closed here with a score of 0.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const row = await ownExam(user, (await params).id);
  if (row instanceof Response) return row;
  const nextAttemptAt = new Date(nextAttemptOf(row)).toISOString();

  if (isOpen(row))
    return json({
      state: "open",
      id: row.id,
      districtId: row.districtId,
      startedAt: row.startedAt.toISOString(),
      deadline: new Date(deadlineOf(row)).toISOString(),
      serverNow: new Date().toISOString(),
      paper: publicPaperFor(row),
    });

  let record = row.answers as ExamRecord | null;
  if (!row.submittedAt) {
    record = { answers: null, result: timeUp, late: true };
    await db()
      .update(schema.examAttempts)
      .set({ submittedAt: new Date(deadlineOf(row)), score: 0, passed: false, answers: record })
      .where(and(eq(schema.examAttempts.id, row.id), isNull(schema.examAttempts.submittedAt)));
  }
  return json({ state: "submitted", id: row.id, districtId: row.districtId, result: record?.result ?? timeUp, late: !!record?.late, certificateId: record?.certificateId ?? null, nextAttemptAt });
}
