import { schema } from "@underhood/db";
import { EXAM } from "@underhood/game";
import { db } from "@/lib/env";
import { examDistrict, examSeed, examStatus, publicPaperFor } from "@/lib/exam";
import { uuidv7 } from "@/lib/game";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Eligibility for the district's certification exam: licenses held, next attempt, certificate. */
export async function GET(req: Request, { params }: { params: Promise<{ district: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const district = examDistrict((await params).district);
  if (!district) return error(404, "not_found", "No exam for this district.");
  return json(await examStatus(user, district));
}

/**
 * Starts an attempt (or resumes the open one). The paper is built from a seed stored only on the
 * server; the clock starts now and the server enforces it on submit.
 */
export async function POST(req: Request, { params }: { params: Promise<{ district: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const district = examDistrict((await params).district);
  if (!district) return error(404, "not_found", "No exam for this district.");
  const status = await examStatus(user, district);
  if (status.inProgress) return json({ attemptId: status.inProgress.id, resumed: true });
  if (status.certificate) return error(409, "certified", "You already hold this certificate.");
  if (!status.licensesOk) return error(403, "licenses_missing", "Earn all three of the district's licenses first.");
  if (status.nextAttemptAt) return error(409, "too_soon", status.nextAttemptAt);
  const [row] = await db().insert(schema.examAttempts).values({ id: uuidv7(), userId: user.id, districtId: district, seed: examSeed() }).returning();
  if (!row) return error(500, "exam_failed");
  // build once here so a broken paper fails before the clock matters
  publicPaperFor(row);
  return json({ attemptId: row.id, resumed: false, durationMs: EXAM.durationMs });
}
