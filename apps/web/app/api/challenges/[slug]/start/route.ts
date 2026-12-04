import { and, eq, sql } from "drizzle-orm";
import { schema, uuidv7 } from "@underhood/db";
import { phaseOf, REVIEW_GRACE_MS } from "@/lib/challenges";
import { challengeBySlug, configOf, entryOf, publicChallenge, publicReviewItems, reviewItems, type EntryDetails } from "@/lib/challenges-server";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const E = schema.challengeEntries;

/**
 * Starts (or resumes) a review run. The server starts the clock and keeps it in the entry; the
 * client gets code only, never which snippets are flawed. Reloading mid-run resumes the same
 * run instead of using another attempt.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const c = await challengeBySlug((await params).slug, { published: true });
  if (!c) return error(404, "not_found", "No such challenge.");
  const cfg = configOf(c);
  if (!cfg || cfg.kind !== "review") return error(400, "not_review", "This challenge is played in its mission.");
  if (phaseOf(c) !== "live") return error(409, "closed", phaseOf(c) === "upcoming" ? "This challenge hasn't started yet." : "This challenge is over.");
  const limitMs = cfg.config.timeLimitSec * 1000;
  const items = publicReviewItems(reviewItems(cfg.config));
  const entry = await entryOf(c.id, user.id);
  const details = (entry?.details ?? {}) as EntryDetails;
  const now = Date.now();
  const base = { challenge: publicChallenge(c), limitMs, items, now, maxAttempts: cfg.config.maxAttempts };

  if (details.run && now - details.run.startedAt <= limitMs + REVIEW_GRACE_MS)
    return json({ ...base, startedAt: details.run.startedAt, attempt: entry!.attempts, resumed: true });
  if ((entry?.attempts ?? 0) >= cfg.config.maxAttempts)
    return error(429, "no_attempts", `That's all ${cfg.config.maxAttempts} of your runs. Your best one stands.`);

  const run: EntryDetails = { ...details, run: { startedAt: now } };
  if (!entry) {
    const rows = await db()
      .insert(E)
      .values({ id: uuidv7(), challengeId: c.id, userId: user.id, attempts: 1, details: run, score: 0, timeMs: null })
      .onConflictDoNothing()
      .returning({ id: E.id });
    if (!rows.length) return error(409, "retry", "Another run just started. Reload the page.");
  } else {
    // Conditional on the attempt count, so two tabs can't start two runs for one attempt.
    const rows = await db()
      .update(E)
      .set({ attempts: sql`${E.attempts} + 1`, details: run, updatedAt: new Date() })
      .where(and(eq(E.id, entry.id), eq(E.attempts, entry.attempts)))
      .returning({ id: E.id });
    if (!rows.length) return error(409, "retry", "Another run just started. Reload the page.");
  }
  return json({ ...base, startedAt: now, attempt: (entry?.attempts ?? 0) + 1, resumed: false });
}
