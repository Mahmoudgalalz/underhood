import { z } from "zod";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { checkBadges } from "@/lib/badges";
import { db } from "@/lib/env";
import { aiBudget, aiGrader, aiUsageUpdate } from "@/lib/grader";
import { error, json } from "@/lib/http";
import { ownIncident } from "@/lib/incidents";
import { gradePostmortem, LINE_MAX, purgePostmortems } from "@/lib/postmortem";
import { purgeProfile } from "@/lib/profile";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const Line = z.string().trim().min(3).max(LINE_MAX);
const Body = z.object({ lines: z.tuple([Line, Line, Line]) });

/**
 * The written postmortem after a trace: what broke, why review missed it, what check would catch
 * it. Graded once by rubric (Claude, keyword fallback), stored on the consequence, shown on the
 * public profile. One per incident, so it costs at most one Claude call.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const c = await ownIncident(user, (await params).id);
  if (c instanceof Response) return c;
  if (c.status === "fired") return error(409, "not_traced", "Trace the incident first.");
  if (c.postmortem) return error(409, "already_written", "You already wrote this postmortem.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", `Write all three lines, up to ${LINE_MAX} characters each.`);

  const budget = aiBudget(user);
  const pm = await gradePostmortem(c.flawId, body.data.lines, aiGrader(budget));
  const postmortem = { text: pm.text, score: pm.score, items: pm.items };
  const d = db();
  const write = d.update(schema.consequences).set({ postmortem }).where(eq(schema.consequences.id, c.id));
  if (budget.calls) await d.batch([write, aiUsageUpdate(user, budget.calls)]);
  else await write;
  await Promise.all([purgePostmortems(user.handle), purgeProfile(user.handle)]);
  const badges = await checkBadges(user.id);
  return json({ postmortem, feedback: pm.feedback, badges });
}
