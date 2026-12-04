import { z } from "zod";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { ENERGY } from "@underhood/game";
import { getMission } from "@/lib/content";
import { cannedWhy, echoAsk, echoWhy } from "@/lib/echo";
import { db } from "@/lib/env";
import { aiBudget, aiUsageUpdate } from "@/lib/grader";
import { ownAttempt } from "@/lib/game";
import { error, json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";
const Turn = z.object({ who: z.enum(["echo", "you"]), text: z.string().max(500) });
const Body = z.object({
  action: z.enum(["why", "hint", "ask"]),
  line: z.number().int().positive().optional(),
  file: z.string().max(64).optional(),
  /** "ask": the player's free-form message, and the last few lines of the chat for context. */
  question: z.string().trim().min(1).max(300).optional(),
  history: z.array(Turn).max(8).default([]),
});

/**
 * Talk to Echo, spending its energy: "Ask why" on a line (10), a free-form question (10) or an
 * authored hint (20). `live` says whether Claude answered or Echo fell back to canned lines.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const a = await ownAttempt(user, (await params).id);
  if (a instanceof Response) return a;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request");
  const m = getMission(a.missionId)!;
  if (m.type === "manual" || (m.type === "outage" && a.phase !== "brief") || a.phase === "own" || a.phase === "done") return error(409, "echo_offline", "echo is offline.");
  if (body.data.action === "ask" && !body.data.question) return error(400, "bad_request", "Ask Echo something.");
  const cost = ENERGY[body.data.action === "ask" ? "why" : body.data.action];
  if (a.energyUsed + cost > ENERGY.start) return error(409, "no_energy", "echo is out of energy.");

  let message: string;
  let live = false;
  const budget = aiBudget(user);
  // Echo talks about the patch the player actually has (pre-authored, so scoring stays fixed).
  const variant = m.patchVariants.find((v) => v.id === a.patchVariantId);
  if (body.data.action === "hint") {
    const used = Math.floor((a.energyUsed - (a.patchVariantId ? ENERGY.generate : 0)) / ENERGY.hint);
    message = m.hints[Math.min(Math.max(used, 0), m.hints.length - 1)] ?? "no hints left. you've got this.";
  } else if (body.data.action === "ask") {
    const files = a.phase === "brief" || !variant ? m.starterFiles : m.type === "outage" && variant.delivered ? variant.delivered : variant.files;
    ({ text: message, live } = await echoAsk(m, a.phase, files, body.data.question!, body.data.history, budget));
  } else if (variant) {
    ({ text: message, live } = await echoWhy(m, variant.files, body.data.line, body.data.file, budget));
  } else message = cannedWhy(m, body.data.line);
  const energyUsed = a.energyUsed + cost;
  const write = db().update(schema.attempts).set({ energyUsed }).where(eq(schema.attempts.id, a.id));
  if (budget.calls) await db().batch([write, aiUsageUpdate(user, budget.calls)]);
  else await write;
  return json({ message, energyUsed, live });
}
