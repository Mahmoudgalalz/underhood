import { z } from "zod";
import { and, eq, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { schema } from "@underhood/db";
import { levelInfo, nextRank } from "@underhood/game";
import { db } from "@/lib/env";
import { licensesOf, pendingIncidents, progress } from "@/lib/game";
import { GUEST_COOKIE, mergeGuest } from "@/lib/guest";
import { handleProblem } from "@/lib/handles";
import { error, json } from "@/lib/http";
import { getUser, requireUser } from "@/lib/session";
import { purgeProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

/** User, rank, XP, licenses, progress per mission, pending incidents. Merges guest progress once. */
export async function GET(req: Request) {
  let user = await getUser(req);
  if (!user) return json({ user: null });
  const jar = await cookies();
  const merged = await mergeGuest(user, jar.get(GUEST_COOKIE)?.value ?? null);
  if (merged) {
    jar.delete(GUEST_COOKIE);
    user = (await getUser(req))!;
  }
  const [best, licenses, incidents, badges] = await Promise.all([
    progress(user.id),
    licensesOf(user.id),
    pendingIncidents(user.id),
    db().select({ id: schema.userBadges.badgeId }).from(schema.userBadges).where(eq(schema.userBadges.userId, user.id)),
  ]);
  return json({
    user: { id: user.id, handle: user.handle, email: user.email, image: user.image, xp: user.xp, rank: user.rank, aiUsage: user.aiUsage, settings: user.settings ?? {} },
    nextRank: nextRank(user.xp),
    level: levelInfo(user.xp, user.rank),
    badges: badges.map((b) => b.id),
    licenses: licenses.map((l) => ({ id: l.licenseId, state: l.state })),
    progress: Object.fromEntries(best),
    incidents,
    merged,
  });
}

const Patch = z.object({
  handle: z.string().max(20).optional(),
  aiUsage: z.enum(["daily", "sometimes", "rarely"]).optional(),
  settings: z.object({ reducedMotion: z.boolean().optional(), sound: z.boolean().optional(), echoSpeed: z.number().min(0.5).max(3).optional() }).optional(),
});

export async function PATCH(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = Patch.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request");
  const { handle, aiUsage, settings } = body.data;
  if (handle !== undefined) {
    const h = handle.toLowerCase();
    const problem = handleProblem(h);
    if (problem) return error(400, "invalid_handle", problem);
    const taken = await db().query.user.findFirst({ where: and(eq(schema.user.handle, h), ne(schema.user.id, user.id)), columns: { id: true } });
    if (taken) return error(409, "handle_taken", "That handle is taken.");
  }
  await db()
    .update(schema.user)
    .set({
      ...(handle !== undefined ? { handle: handle.toLowerCase() } : {}),
      ...(aiUsage ? { aiUsage } : {}),
      ...(settings ? { settings: { ...(user.settings ?? {}), ...settings } } : {}),
    })
    .where(eq(schema.user.id, user.id));
  await purgeProfile(user.handle);
  return json({ ok: true });
}

/** Delete account: hard delete of every row that belongs to the user, after a typed confirmation. */
export async function DELETE(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = z.object({ confirm: z.string() }).safeParse(await req.json().catch(() => null));
  if (!body.success || body.data.confirm !== (user.handle ?? "delete")) return error(400, "confirm", "Type your handle to confirm.");
  const d = db();
  await d.batch([
    d.delete(schema.consequences).where(eq(schema.consequences.userId, user.id)),
    d.delete(schema.attempts).where(eq(schema.attempts.userId, user.id)),
    d.delete(schema.userLicenses).where(eq(schema.userLicenses.userId, user.id)),
    d.delete(schema.guestImports).where(eq(schema.guestImports.userId, user.id)),
    d.delete(schema.session).where(eq(schema.session.userId, user.id)),
    d.delete(schema.account).where(eq(schema.account.userId, user.id)),
    d.delete(schema.user).where(eq(schema.user.id, user.id)),
  ]);
  await purgeProfile(user.handle);
  const jar = await cookies();
  for (const c of jar.getAll()) if (c.name.includes("uh.session")) jar.delete(c.name);
  return json({ ok: true });
}
