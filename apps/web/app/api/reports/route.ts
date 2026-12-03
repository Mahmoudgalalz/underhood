import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { schema, uuidv7 } from "@underhood/db";
import { cf, db } from "@/lib/env";
import { error, json, rateLimited } from "@/lib/http";
import { getUser } from "@/lib/session";
import { verifyTurnstile } from "@/lib/turnstile";

export const dynamic = "force-dynamic";

const Body = z.object({
  text: z.string().trim().min(3).max(2000),
  page: z.string().max(300),
  attemptId: z.string().max(64).optional(),
  turnstileToken: z.string().max(4096).optional(),
});

/**
 * "Report a problem". Signed-in players: rate-limited per user, and the attempt id is kept only if
 * it's theirs. Guests: Turnstile plus a per-IP limit, user_id null. One D1 write either way.
 */
export async function POST(req: Request) {
  const ip = req.headers.get("cf-connecting-ip") ?? "local";
  const user = await getUser(req);
  if (await rateLimited(user ? `rp:${user.id}` : `rp:${ip}`)) return error(429, "rate_limited", "Too many reports. Wait a minute.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", "Tell us a little more (3 characters or more).");
  if (!user && cf().APP_ENV !== "local" && !(await verifyTurnstile(body.data.turnstileToken, ip)))
    return error(403, "turnstile", "We couldn't verify this browser. Try again.");

  let attemptId: string | null = null;
  if (user && body.data.attemptId) {
    const own = await db().query.attempts.findFirst({
      where: and(eq(schema.attempts.id, body.data.attemptId), eq(schema.attempts.userId, user.id)),
      columns: { id: true },
    });
    attemptId = own?.id ?? null;
  }
  // Path only: drop the query string so tokens in URLs (magic links) never land in a report.
  const page = body.data.page.split(/[?#]/)[0]!.slice(0, 200) || "/";
  await db().insert(schema.reports).values({ id: uuidv7(), userId: user?.id ?? null, attemptId, page, text: body.data.text });
  return json({ ok: true });
}
