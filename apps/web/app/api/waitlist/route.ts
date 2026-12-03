import { z } from "zod";
import { schema } from "@underhood/db";
import { cf, db } from "@/lib/env";
import { error, json, rateLimited } from "@/lib/http";
import { verifyTurnstile } from "@/lib/turnstile";

export const dynamic = "force-dynamic";
const Body = z.object({
  email: z.string().email().max(254),
  teamSize: z.enum(["1", "2-10", "11-50", "51-200", "200+"]).optional(),
  role: z.enum(["manager", "lead", "developer", "educator", "other"]).optional(),
  turnstileToken: z.string().max(4096).optional(),
});

export async function POST(req: Request) {
  const ip = req.headers.get("cf-connecting-ip") ?? "local";
  if (await rateLimited(`wl:${ip}`)) return error(429, "rate_limited");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", "Enter a valid work email.");
  if (cf().APP_ENV !== "local" && !(await verifyTurnstile(body.data.turnstileToken, ip))) return error(403, "turnstile", "We couldn't verify this browser. Try again.");
  const { teamSize, role } = body.data;
  const extra = { ...(teamSize ? { teamSize } : {}), ...(role ? { role } : {}) };
  // Joining again with a size or role fills them in; the original join date stays.
  const insert = db().insert(schema.waitlist).values({ email: body.data.email.toLowerCase(), ...extra });
  await (Object.keys(extra).length ? insert.onConflictDoUpdate({ target: schema.waitlist.email, set: extra }) : insert.onConflictDoNothing());
  return json({ ok: true });
}
