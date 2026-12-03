import { z } from "zod";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { flawsFromChecks } from "@underhood/game";
import { flaws, getMission } from "@/lib/content";
import { db } from "@/lib/env";
import { inPhase, ownAttempt, scoredReview } from "@/lib/game";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const result = z.object({ name: z.string().max(200), status: z.enum(["pass", "fail"]) });
const Body = z.object({
  results: z.array(result).max(20),
  /** Hidden detector results on what shipped. Never shown to the player. */
  checks: z.array(result).max(20).default([]),
  /** "Prove it with a test": the player's own test, run on Echo's patch and on what shipped. */
  proof: z.object({ failsOnPatch: z.boolean(), passesOnShipped: z.boolean() }).optional(),
  /** The run hit the sandbox's event cap; feeds the Infinite Loop badge. */
  eventCapHit: z.boolean().optional(),
});
const names = (files: Record<string, string>) => [...Object.values(files).join("\n").matchAll(/\b(?:it|test)\(\s*["'`](.+?)["'`]/g)].map((x) => x[1]!);

/**
 * Records a Deploy (results come from the browser sandbox, trusted in the MVP; see spec).
 * Deploy points are for the acceptance tests. The hidden checks decide which flaws shipped, and
 * so which incident fires later. For an approved flawed patch the server knows the answer itself.
 */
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
  const passed = names(m.tests).every((n) => body.data.results.some((r) => r.name === n && r.status === "pass"));

  const checkNames = names(m.detectors);
  const failed = checkNames.filter((n) => !body.data.checks.some((r) => r.name === n && r.status === "pass"));
  const shipped = new Set(flawsFromChecks(m, failed, flaws));
  const variant = m.patchVariants.find((v) => v.id === a.patchVariantId);
  if (a.verdict === "approve" && variant) for (const f of variant.flaws) shipped.add(f);
  const shippedRow = { flaws: [...shipped], checksPassed: checkNames.length - failed.length, checksTotal: checkNames.length, ...(body.data.eventCapHit ? { eventCapHit: true } : {}) };

  const { review } = scoredReview(a);
  const p = body.data.proof;
  const proof = p ? { ...p, valid: review?.verdict === "reject" && p.failsOnPatch && p.passesOnShipped } : null;
  await db()
    .update(schema.attempts)
    .set({ testsPassed: passed, testResults: body.data.results, shipped: shippedRow, proof, phase: "own" })
    .where(eq(schema.attempts.id, a.id));
  return json({ testsPassed: passed, proofValid: proof?.valid ?? null, phase: "own" });
}
