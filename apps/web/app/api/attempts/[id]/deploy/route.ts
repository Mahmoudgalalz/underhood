import { z } from "zod";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { getMission } from "@/lib/content";
import { db } from "@/lib/env";
import { inPhase, ownAttempt } from "@/lib/game";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const Body = z.object({ results: z.array(z.object({ name: z.string().max(200), status: z.enum(["pass", "fail"]) })).max(20) });

/** Records test results from the browser sandbox (trusted in the MVP; see spec). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const bad = inPhase(a, "deploy");
  if (bad) return bad;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request");
  const m = getMission(a.missionId)!;
  const expected = [...Object.values(m.tests).join("\n").matchAll(/\b(?:it|test)\(\s*["'`](.+?)["'`]/g)].map((x) => x[1]);
  const passed = expected.every((name) => body.data.results.some((r) => r.name === name && r.status === "pass"));
  await db().update(schema.attempts).set({ testsPassed: passed, testResults: body.data.results, phase: "own" }).where(eq(schema.attempts.id, a.id));
  return json({ testsPassed: passed, phase: "own" });
}
