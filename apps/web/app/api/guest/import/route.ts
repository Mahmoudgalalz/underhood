import { z } from "zod";
import { cookies } from "next/headers";
import { schema } from "@underhood/db";
import { db } from "@/lib/env";
import { GUEST_COOKIE, Snapshot } from "@/lib/guest";
import { error, json, rateLimited } from "@/lib/http";

export const dynamic = "force-dynamic";
const Body = z.object({ guestId: z.string().uuid(), snapshot: Snapshot });

/** Stores the guest snapshot before the GitHub redirect; merged on first /api/me. */
export async function POST(req: Request) {
  const ip = req.headers.get("cf-connecting-ip") ?? "local";
  if (await rateLimited(`gi:${ip}`)) return error(429, "rate_limited");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request");
  const { guestId, snapshot } = body.data;
  await db()
    .insert(schema.guestImports)
    .values({ guestId, snapshot })
    .onConflictDoUpdate({ target: schema.guestImports.guestId, set: { snapshot }, setWhere: undefined });
  (await cookies()).set(GUEST_COOKIE, guestId, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return json({ ok: true });
}
