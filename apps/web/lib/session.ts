import "server-only";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { getAuth } from "./auth";
import { db } from "./env";
import { error, rateLimited } from "./http";

export type SessionUser = typeof schema.user.$inferSelect;

/** Session from the cookie (cached cookie first), then the full user row. */
export async function getUser(req: Request): Promise<SessionUser | null> {
  const session = await getAuth(new URL(req.url).origin).api.getSession({ headers: req.headers });
  if (!session) return null;
  const row = await db().query.user.findFirst({ where: eq(schema.user.id, session.user.id) });
  return row ?? null;
}

/** For handlers: the user, or a 401/429 Response. */
export async function requireUser(req: Request): Promise<SessionUser | Response> {
  const user = await getUser(req);
  if (!user) return error(401, "unauthorized", "Sign in to continue.");
  if (await rateLimited(`u:${user.id}`)) return error(429, "rate_limited", "Slow down a little.");
  return user;
}
