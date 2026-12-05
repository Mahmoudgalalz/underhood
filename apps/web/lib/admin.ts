import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { schema } from "@underhood/db";
import { getAuth } from "./auth";
import { cf, db } from "./env";
import { error } from "./http";
import { requireUser, type SessionUser } from "./session";

/**
 * Admins: `user.role = "admin"`, or an email listed in the comma-separated ADMIN_EMAILS var
 * (wrangler.jsonc vars, or .dev.vars locally). docs/LAUNCH.md says how to make the first one.
 */
export function adminEmails(raw = cf().ADMIN_EMAILS ?? ""): Set<string> {
  return new Set(
    raw
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdmin(user: Pick<SessionUser, "role" | "email"> | null | undefined): boolean {
  if (!user) return false;
  return user.role === "admin" || adminEmails().has(user.email.toLowerCase());
}

/** For Route Handlers: the admin user, or 401 (signed out) / 403 (not an admin). */
export async function requireAdmin(req: Request): Promise<SessionUser | Response> {
  const user = await requireUser(req);
  if (user instanceof Response) return user.status === 401 ? error(403, "forbidden", "Admins only.") : user;
  if (!isAdmin(user)) return error(403, "forbidden", "Admins only.");
  return user;
}

/** The signed-in user for a server component (reads the session cookie from the request headers). */
export async function pageUser(): Promise<SessionUser | null> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  const session = await getAuth(host ? `${proto}://${host}` : undefined).api.getSession({ headers: h });
  if (!session) return null;
  return (await db().query.user.findFirst({ where: eq(schema.user.id, session.user.id) })) ?? null;
}

/** For admin pages: the admin user, or a 404 for everyone else (the area doesn't advertise itself). */
export async function requireAdminPage(): Promise<SessionUser> {
  const user = await pageUser();
  if (!isAdmin(user)) notFound();
  return user!;
}
