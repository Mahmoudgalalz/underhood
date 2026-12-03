import { z } from "zod";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { ENERGY, runBrief } from "@underhood/game";
import { getMission } from "@/lib/content";
import { db } from "@/lib/env";
import { inPhase, ownAttempt } from "@/lib/game";
import { aiBudget, aiGrader, aiUsageUpdate } from "@/lib/grader";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const field = z.string().max(1000).default("");
const Body = z.object({ goal: field, constraints: field, edgeCases: field, doneWhen: field });

/** Grades the brief, picks Echo's patch variant (costs 30 energy). Never returns flaw ids. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const bad = inPhase(a, "brief");
  if (bad) return bad;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request");
  const m = getMission(a.missionId)!;

  if (m.type === "manual") {
    // Echo is locked: the brief is the player's own plan; straight to writing code (deploy phase).
    await db().update(schema.attempts).set({ brief: body.data, phase: "deploy" }).where(eq(schema.attempts.id, a.id));
    return json({ manual: true, phase: "deploy" });
  }
  const budget = aiBudget(user);
  const r = await runBrief(m, body.data, a.id, aiGrader(budget));
  const energyUsed = a.energyUsed + ENERGY.generate;
  const writes = [
    db().update(schema.attempts).set({ brief: body.data, briefScore: r.briefScore, patchVariantId: r.variant.id, phase: "review", energyUsed }).where(eq(schema.attempts.id, a.id)),
  ] as const;
  if (budget.calls) await db().batch([...writes, aiUsageUpdate(user, budget.calls)]);
  else await writes[0];
  return json({ briefScore: r.briefScore, covered: r.covered, missed: r.missed, feedback: r.feedback ?? null, patch: r.patch, energyUsed, phase: "review" });
}
