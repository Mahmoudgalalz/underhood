import { z } from "zod";
import { schema } from "@underhood/db";
import { districts } from "@underhood/content";
import { cf, db } from "@/lib/env";
import { error, json, rateLimited } from "@/lib/http";
import { getUser } from "@/lib/session";
import { verifyTurnstile } from "@/lib/turnstile";

export const dynamic = "force-dynamic";

const closed = districts.filter((d) => !d.isOpen).map((d) => d.id) as [string, ...string[]];
const Body = z.object({
  districtId: z.enum(closed),
  /** Guests only; signed-in players are added with their account email. */
  email: z.string().email().max(254).optional(),
  turnstileToken: z.string().max(4096).optional(),
});

/** "Next district opens": one row per email and district. Signed in: one click. Guests: Turnstile. */
export async function POST(req: Request) {
  const ip = req.headers.get("cf-connecting-ip") ?? "local";
  const user = await getUser(req);
  if (await rateLimited(user ? `dw:${user.id}` : `dw:${ip}`)) return error(429, "rate_limited", "Too many tries. Wait a minute.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", "Enter a valid email.");
  let email = user?.email;
  if (!email) {
    if (!body.data.email) return error(400, "bad_request", "Enter a valid email.");
    if (cf().APP_ENV !== "local" && !(await verifyTurnstile(body.data.turnstileToken, ip))) return error(403, "turnstile", "We couldn't verify this browser. Try again.");
    email = body.data.email;
  }
  await db().insert(schema.districtWaitlist).values({ email: email.toLowerCase(), districtId: body.data.districtId }).onConflictDoNothing();
  return json({ ok: true });
}
