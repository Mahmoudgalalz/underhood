import { z } from "zod";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { getFlaw } from "@/lib/content";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";
import { onCallChallenge } from "@/lib/oncall";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const stats = (s: { onCall?: { correct: number; total: number; week: number } } | null) => s?.onCall ?? { correct: 0, total: 0, week: 0 };

/** This week's on-call trace: the symptom and the candidate patches. The answer stays here. */
export async function GET(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const c = await onCallChallenge(user.id);
  const s = stats(user.settings);
  if (!c) return json({ challenge: null, stats: s });
  const { answerId: _a, flawId: _f, ...pub } = c;
  return json({ challenge: pub, answered: s.week === c.week, stats: s });
}

const Body = z.object({ attemptId: z.string().max(64) });

/** Server-scored. Counts once per week (no XP); answering again shows the answer without counting. */
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request");
  const c = await onCallChallenge(user.id);
  if (!c) return error(404, "not_found", "Nothing to trace this week.");
  if (!c.candidates.some((x) => x.attemptId === body.data.attemptId)) return error(400, "bad_request", "Pick one of the listed patches.");
  const correct = body.data.attemptId === c.answerId;
  const prev = stats(user.settings);
  let s = prev;
  if (prev.week !== c.week) {
    s = { correct: prev.correct + (correct ? 1 : 0), total: prev.total + 1, week: c.week };
    await db()
      .update(schema.user)
      .set({ settings: { ...(user.settings ?? {}), onCall: s } })
      .where(eq(schema.user.id, user.id));
  }
  const flaw = getFlaw(c.flawId)!;
  return json({ correct, counted: prev.week !== c.week, answer: { attemptId: c.answerId, flaw: { category: flaw.category, title: flaw.title, explanation: flaw.explanation } }, stats: s });
}
