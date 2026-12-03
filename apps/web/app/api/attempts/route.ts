import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { publicMission } from "@underhood/game";
import { getMission } from "@/lib/content";
import { db } from "@/lib/env";
import { isUnlocked, pendingIncidents, progress, uuidv7 } from "@/lib/game";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const Body = z.object({ missionId: z.string().max(64) });

/** Start (or resume) an attempt. Returns starter files, the objective and the declarative spec. */
export async function POST(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request");
  const mission = getMission(body.data.missionId);
  if (!mission) return error(404, "not_found", "No such mission.");

  const [best, incidents] = await Promise.all([progress(user.id), pendingIncidents(user.id)]);
  if (incidents.length) return error(409, "incident_pending", incidents[0]!.id);
  if (!isUnlocked(mission.id, best)) return error(403, "locked", "Finish the previous mission first.");

  const existing = await db().query.attempts.findFirst({
    where: and(eq(schema.attempts.userId, user.id), eq(schema.attempts.missionId, mission.id), eq(schema.attempts.status, "in_progress")),
  });
  const attempt =
    existing ??
    (await db()
      .insert(schema.attempts)
      .values({ id: uuidv7(), userId: user.id, missionId: mission.id, phase: "brief" })
      .returning()
      .then((r) => r[0]!));
  if (!attempt) return error(500, "attempt_failed");
  return json({ attemptId: attempt.id, phase: attempt.phase, energyUsed: attempt.energyUsed, mission: publicMission(mission) });
}
