import { getMission } from "@/lib/content";
import { inPhase, ownAttempt } from "@/lib/game";
import { json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * The mission's test files, released only from the Deploy phase on: the acceptance tests the
 * player sees, and the hidden checks the client runs on what ships without showing them.
 * SPEC-GAP: the checks reach the browser (results are client-reported in the MVP anyway); they're
 * released only after the verdict is locked, and the UI never displays them.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const bad = inPhase(a, "deploy", "own", "done");
  if (bad) return bad;
  const m = getMission(a.missionId)!;
  return json({ tests: m.tests, checks: m.detectors });
}
