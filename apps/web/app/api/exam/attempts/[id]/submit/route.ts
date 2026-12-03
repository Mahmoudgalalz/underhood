import { z } from "zod";
import { and, eq, isNull } from "drizzle-orm";
import { schema } from "@underhood/db";
import { scoreExam } from "@underhood/game";
import { checkBadges } from "@/lib/badges";
import { certificateId, purgeCertificate } from "@/lib/certificates";
import { db } from "@/lib/env";
import { examContent, isOpen, nextAttemptOf, ownExam, paperFor, type ExamRecord } from "@/lib/exam";
import { error, json } from "@/lib/http";
import { purgeProfile } from "@/lib/profile";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const key = z.string().max(8);
const category = z.enum(["race-condition", "missing-await", "unhandled-rejection", "off-by-one", "wrong-api", "other"]);
const Body = z.object({
  drills: z.record(key, z.array(z.string().max(4)).max(6)).default({}),
  review: z
    .record(
      key,
      z.object({
        verdict: z.enum(["approve", "reject"]),
        category: category.optional(),
        lines: z.array(z.object({ file: z.string().max(64), line: z.number().int().positive() })).max(20).default([]),
      }),
    )
    .default({}),
  incident: z.object({ candidate: key.optional(), category: category.optional() }).default({}),
});

/**
 * Scores the exam on the server from the stored seed: orders, verdicts and picks only. The clock is
 * the server's (started_at + 30 min + grace). A pass issues the certificate in the same request.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const row = await ownExam(user, (await params).id);
  if (row instanceof Response) return row;
  if (row.submittedAt) return error(409, "already_submitted", "This exam is already in.");
  if (!isOpen(row)) return error(409, "time_up", "Time ran out on this exam.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", body.error.issues[0]?.message);

  const result = scoreExam(paperFor(row), body.data, examContent);
  const now = new Date();
  const record: ExamRecord = { answers: body.data, result };
  const E = schema.examAttempts;
  // conditional on still being unsubmitted, so a double submit can't issue two certificates
  const closed = await db()
    .update(E)
    .set({ submittedAt: now, score: result.score, passed: result.passed, answers: record })
    .where(and(eq(E.id, row.id), isNull(E.submittedAt)))
    .returning({ id: E.id });
  if (!closed.length) return error(409, "already_submitted", "This exam is already in.");

  let certId: string | null = null;
  if (result.passed && result.band) {
    for (let i = 0; i < 3 && !certId; i++) {
      const id = certificateId(row.districtId, now.getUTCFullYear());
      try {
        await db().batch([
          db().insert(schema.certificates).values({ id, userId: user.id, districtId: row.districtId, score: result.score, scoreBand: result.band, issuedAt: now }),
          db().update(E).set({ answers: { ...record, certificateId: id } }).where(eq(E.id, row.id)),
        ]);
        certId = id;
      } catch {
        // id clash: try a fresh one
      }
    }
    if (!certId) return error(500, "certificate_failed", "Your pass is recorded, but the certificate failed to issue. Report a problem and we'll fix it.");
    await Promise.all([purgeProfile(user.handle), purgeCertificate(certId)]);
  }
  const badges = await checkBadges(user.id);
  return json({ badges, result, certificateId: certId, nextAttemptAt: new Date(nextAttemptOf(row)).toISOString() });
}
