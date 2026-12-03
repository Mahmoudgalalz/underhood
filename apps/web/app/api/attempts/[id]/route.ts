import { publicMission, publicPatch } from "@underhood/game";
import { getMission } from "@/lib/content";
import { clientBreakdown, ownAttempt } from "@/lib/game";
import { json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Attempt state, for resuming and for the result screen. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const m = getMission(a.missionId)!;
  const variant = a.patchVariantId ? m.patchVariants.find((v) => v.id === a.patchVariantId) : undefined;
  return json({
    attemptId: a.id,
    phase: a.phase,
    status: a.status,
    energyUsed: a.energyUsed,
    mission: publicMission(m),
    brief: a.brief,
    briefScore: a.briefScore,
    patch: variant ? publicPatch(m, variant) : null,
    verdict: a.verdict,
    rebriefs: a.history?.length ?? 0,
    breakdown: clientBreakdown(a.breakdown),
  });
}
