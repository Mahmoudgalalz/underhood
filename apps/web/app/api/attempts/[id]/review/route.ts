import { z } from "zod";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { db } from "@/lib/env";
import { inPhase, ownAttempt } from "@/lib/game";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const category = z.enum(["race-condition", "missing-await", "unhandled-rejection", "off-by-one", "wrong-api", "other"]);
const Body = z
  .object({
    verdict: z.enum(["approve", "reject"]),
    category: category.optional(),
    lines: z.array(z.object({ file: z.string().max(64), line: z.number().int().positive() })).max(40).default([]),
  })
  .refine((b) => b.verdict === "approve" || (b.category && b.lines.length > 0), "Reject needs a flaw category and at least one flagged line.");

/** Records the verdict. Deliberately returns nothing about correctness. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const bad = inPhase(a, "review");
  if (bad) return bad;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", body.error.issues[0]?.message);
  const { verdict, category: cat, lines } = body.data;
  await db()
    .update(schema.attempts)
    .set({ verdict, rejectCategory: cat ?? null, flaggedLines: lines.map((l) => l.line), phase: "deploy", answers: [{ review: { verdict, category: cat, lines } }] })
    .where(eq(schema.attempts.id, a.id));
  return json({ phase: "deploy" });
}
