import { getMission } from "@/lib/content";
import { inPhase, ownAttempt } from "@/lib/game";
import { json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The mission's test files, released only from the Deploy phase on. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const bad = inPhase(a, "deploy", "own", "done");
  if (bad) return bad;
  return json({ tests: getMission(a.missionId)!.tests });
}
