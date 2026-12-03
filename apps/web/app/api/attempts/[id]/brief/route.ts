import { z } from "zod";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { BRIEF_FIELD_MAX, ENERGY, runBrief } from "@underhood/game";
import { flaws, getMission } from "@/lib/content";
import { db } from "@/lib/env";
import { inPhase, missStats, ownAttempt, seenVariants } from "@/lib/game";
import { aiBudget, aiGrader, aiUsageUpdate } from "@/lib/grader";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const field = z.string().max(BRIEF_FIELD_MAX).default("");
const Body = z.object({ goal: field, constraints: field, edgeCases: field, doneWhen: field });

/**
 * Grades the brief and picks Echo's patch (costs 30 energy): an unseen variant of the brief's
 * tier, weighted toward the flaw categories this player misses. Returns how many rubric items the
 * brief covered, never which, and never flaw ids.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const bad = inPhase(a, "brief");
  if (bad) return bad;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", `Each brief field is at most ${BRIEF_FIELD_MAX} characters.`);
  const m = getMission(a.missionId)!;

  if (m.type === "manual") {
    // Echo is locked: the brief is the player's own plan; straight to writing code (deploy phase).
    await db().update(schema.attempts).set({ brief: body.data, phase: "deploy" }).where(eq(schema.attempts.id, a.id));
    return json({ manual: true, phase: "deploy" });
  }
  if (a.energyUsed + ENERGY.generate > ENERGY.start) return error(409, "no_energy", "echo is out of energy.");
  const [seen, misses] = await Promise.all([seenVariants(user.id, m.id), missStats(user.id)]);
  // A re-brief never gets the patch it just rejected.
  if (a.patchVariantId) seen.add(a.patchVariantId);
  const budget = aiBudget(user);
  const r = await runBrief(m, body.data, `${a.id}:${a.history?.length ?? 0}`, aiGrader(budget), { seen, misses, flaws });
  const energyUsed = a.energyUsed + ENERGY.generate;
  // Hunt goes to Verify first (unless this is a re-brief and the claims were already checked);
  // Outage: Echo drops mid-generate, so the player goes straight to finishing the code.
  const phase = m.type === "outage" ? "deploy" : m.type === "hunt" && !a.verify ? "verify" : "review";
  const writes = [
    db()
      .update(schema.attempts)
      .set({ brief: body.data, briefScore: r.briefScore, patchVariantId: r.variant.id, phase, energyUsed, fresh: a.history?.length ? a.fresh : r.fresh })
      .where(eq(schema.attempts.id, a.id)),
  ] as const;
  if (budget.calls) await db().batch([...writes, aiUsageUpdate(user, budget.calls)]);
  else await writes[0];
  return json({ briefScore: r.briefScore, coveredCount: r.coveredCount, rubricSize: r.rubricSize, feedback: r.feedback ?? null, patch: r.patch, energyUsed, phase });
}
