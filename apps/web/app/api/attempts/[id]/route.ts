import { getMission } from "@/lib/content";
import { ownAttempt } from "@/lib/game";
import { json } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { publicMission } from "@underhood/game";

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
    patch: variant ? { files: variant.files, echoMessage: variant.echoMessage } : null,
    verdict: a.verdict,
    breakdown: a.breakdown,
  });
}
