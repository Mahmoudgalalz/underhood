import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { ENERGY } from "@underhood/game";
import { getMission } from "@/lib/content";
import { db } from "@/lib/env";
import { inPhase, ownAttempt } from "@/lib/game";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * The Reject path's second option: instead of fixing Echo's patch by hand, write a new brief and
 * spend another 30 energy on a new patch. The first patch and its review stay on record and are
 * the ones scored; the new patch is reviewed again before it ships.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const bad = inPhase(a, "deploy");
  if (bad) return bad;
  const m = getMission(a.missionId)!;
  if (m.type !== "assisted" && m.type !== "hunt") return error(409, "no_rebrief", "Echo can't take another brief on this mission.");
  if (a.verdict !== "reject" || !a.patchVariantId) return error(409, "no_rebrief", "Re-briefing is for a patch you rejected.");
  if (a.energyUsed + ENERGY.generate > ENERGY.start) return error(409, "no_energy", "echo is out of energy.");
  const review = (a.answers as { review?: unknown }[] | null)?.[0]?.review ?? null;
  const history = [...(a.history ?? []), { variantId: a.patchVariantId, briefScore: a.briefScore, review }];
  await db().update(schema.attempts).set({ history, phase: "brief", verdict: null, rejectCategory: null, flaggedLines: [] }).where(eq(schema.attempts.id, a.id));
  return json({ phase: "brief", brief: a.brief });
}
