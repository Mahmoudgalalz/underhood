import { z } from "zod";
import { and, eq, gt, sql } from "drizzle-orm";
import { schema } from "@underhood/db";
import { getAuth } from "@/lib/auth";
import { cf, db } from "@/lib/env";
import { Snapshot } from "@/lib/guest";
import { error, json } from "@/lib/http";
import { verifyTurnstile } from "@/lib/turnstile";

export const dynamic = "force-dynamic";
const Body = z.object({
  email: z.string().email().max(254),
  turnstileToken: z.string().max(4096).optional(),
  callbackURL: z.string().startsWith("/").max(200).default("/city"),
  guest: z.object({ guestId: z.string().uuid(), snapshot: Snapshot }).optional(),
});
const HOUR = 60 * 60 * 1000;

/**
 * Email magic link: Turnstile, then 3 per email and 10 per IP per hour, then Better Auth sends the
 * link. Same response for known and unknown emails (no account probing).
 */
export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", "Enter a valid email address.");
  const { email: rawEmail, turnstileToken, callbackURL, guest } = body.data;
  const email = rawEmail.toLowerCase().trim();
  const ip = req.headers.get("cf-connecting-ip") ?? "local";
  if (cf().APP_ENV !== "local" && !(await verifyTurnstile(turnstileToken, ip))) return error(403, "turnstile", "We couldn't verify this browser. Try again.");

  const R = schema.authRate;
  const since = Date.now() - HOUR;
  const [byEmail, byIp] = await Promise.all(
    [`e:${email}`, `ip:${ip}`].map((key) => db().select({ n: sql<number>`count(*)` }).from(R).where(and(eq(R.key, key), gt(R.createdAt, since))).then((r) => r[0]?.n ?? 0)),
  );
  if (byEmail! >= 3 || byIp! >= 10) return error(429, "rate_limited", "Too many links requested. Try again in an hour.");

  const now = Date.now();
  await db().batch([
    db().insert(R).values([{ key: `e:${email}`, createdAt: now }, { key: `ip:${ip}`, createdAt: now }]),
    db().delete(R).where(gt(sql`${now - 2 * HOUR}`, R.createdAt)),
    ...(guest
      ? [db().insert(schema.guestImports).values({ guestId: guest.guestId, email, snapshot: guest.snapshot }).onConflictDoUpdate({ target: schema.guestImports.guestId, set: { email, snapshot: guest.snapshot } })]
      : []),
  ]);
  await getAuth(new URL(req.url).origin).api.signInMagicLink({
    body: { email, callbackURL: `/auth/verify?next=${encodeURIComponent(callbackURL)}`, newUserCallbackURL: "/welcome", errorCallbackURL: "/auth/verify?error=expired" },
    headers: req.headers,
  });
  return json({ ok: true });
}
