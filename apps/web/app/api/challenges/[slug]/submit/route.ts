import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { schema } from "@underhood/db";
import { REVIEW_GRACE_MS, reviewAnswer, scoreReview } from "@/lib/challenges";
import { challengeBySlug, configOf, entryOf, resultWrites, reviewItems, standings, type EntryDetails } from "@/lib/challenges-server";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const E = schema.challengeEntries;
const Body = z.object({ answers: z.array(reviewAnswer).max(12) });

/**
 * Scores a review run on the server: the set comes from the challenge seed, the time from the
 * stored start. The answers (lines, categories) are NOT sent back while the challenge is live,
 * only which snippets you got right, so later runs and other players can't learn them.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", body.error.issues[0]?.message);
  const c = await challengeBySlug((await params).slug, { published: true });
  if (!c) return error(404, "not_found", "No such challenge.");
  const cfg = configOf(c);
  if (!cfg || cfg.kind !== "review") return error(400, "not_review", "This challenge is played in its mission.");
  const entry = await entryOf(c.id, user.id);
  const details = (entry?.details ?? {}) as EntryDetails;
  if (!entry || !details.run) return error(409, "no_run", "No run in progress. Start one first.");

  const now = Date.now();
  const ms = now - details.run.startedAt;
  const limitMs = cfg.config.timeLimitSec * 1000;
  const over = ms > limitMs + REVIEW_GRACE_MS || now > +c.endsAt + REVIEW_GRACE_MS;
  const items = reviewItems(cfg.config);
  const scored = scoreReview(
    items.map((it) => (it.kind === "flawed" ? { lines: it.puzzle.lines, category: it.puzzle.category } : null)),
    body.data.answers,
  );
  const results = scored.results.map((r) => ({ points: r.points, verdictRight: r.verdictRight, lineRight: r.lineRight, categoryRight: r.categoryRight }));
  const last = { score: scored.score, max: scored.max, ms, over, at: now };

  // Claim the run: only the first submit for this start counts.
  const claimed = await db()
    .update(E)
    .set({ details: { ...details, run: null, last }, updatedAt: new Date() })
    .where(and(eq(E.id, entry.id), sql`json_extract(${E.details}, '$.run.startedAt') = ${details.run.startedAt}`))
    .returning({ id: E.id });
  if (!claimed.length) return error(409, "finished", "This run is already scored.");

  let better = false;
  let xpGain = 0;
  if (!over) {
    const r = resultWrites(c.id, user, entry, { score: scored.score, timeMs: ms, best: { results, ms } }, { details: { run: null, last } });
    better = r.better;
    xpGain = r.xpGain;
    await db().batch(r.writes as [any, ...any[]]);
  }
  const board = await standings(c.id, user.id);
  return json({
    score: scored.score,
    max: scored.max,
    ms,
    over,
    better,
    xpGain,
    results,
    attemptsLeft: Math.max(0, cfg.config.maxAttempts - entry.attempts),
    best: board.entry ? { score: board.entry.score, timeMs: board.entry.timeMs } : null,
    me: board.me,
  });
}
