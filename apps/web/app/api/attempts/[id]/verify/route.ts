import { z } from "zod";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { getMission } from "@/lib/content";
import { db } from "@/lib/env";
import { inPhase, ownAttempt } from "@/lib/game";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const Body = z.object({ claims: z.array(z.object({ id: z.string().max(64), real: z.boolean() })).max(10) });

/**
 * Hunt missions, the Verify step: the player's call on each of Echo's claims (real or made up),
 * after checking them against the docs. Recorded only; like the review, it's judged later.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const bad = inPhase(a, "verify");
  if (bad) return bad;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request");
  const v = getMission(a.missionId)!.patchVariants.find((x) => x.id === a.patchVariantId);
  const ids = new Set(v?.claims.map((c) => c.id) ?? []);
  const claims = body.data.claims.filter((c) => ids.has(c.id));
  if (claims.length < ids.size) return error(400, "bad_request", "Mark every claim as real or made up.");
  await db().update(schema.attempts).set({ verify: claims, phase: "review" }).where(eq(schema.attempts.id, a.id));
  return json({ phase: "review" });
}
