import { z } from "zod";
import { avatarImageOf, isGithubAvatar } from "@/lib/avatar";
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
import { isAdmin } from "@/lib/admin";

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
    user: { id: user.id, handle: user.handle, email: user.email, image: user.image, avatarSeed: user.avatarSeed, avatarImage: avatarImageOf(user), hasGithubPhoto: isGithubAvatar(user.image), github: user.github ?? null, xp: user.xp, rank: user.rank, aiUsage: user.aiUsage, settings: user.settings ?? {} },
    nextRank: nextRank(user.xp),
    level: levelInfo(user.xp, user.rank),
    badges: badges.map((b) => b.id),
    licenses: licenses.map((l) => ({ id: l.licenseId, state: l.state })),
    progress: Object.fromEntries(best),
    incidents,
    merged,
    isAdmin: isAdmin(user),
  });
}

const LearningScore = z.object({ score: z.number().int().min(0).max(10), at: z.number().int().positive() });
const Patch = z.object({
  handle: z.string().max(20).optional(),
  aiUsage: z.enum(["daily", "sometimes", "rarely"]).optional(),
  /** "Shuffle avatar" in Settings. Null goes back to the default (derived from the user id). */
  avatarSeed: z
    .string()
    .regex(/^[a-z0-9]{1,16}$/i)
    .nullable()
    .optional(),
  settings: z
    .object({
      reducedMotion: z.boolean().optional(),
      sound: z.boolean().optional(),
      echoSpeed: z.number().min(0.5).max(3).optional(),
      timersOff: z.boolean().optional(),
      screenReader: z.boolean().optional(),
      incidentEmail: z.boolean().optional(),
      onCallEmail: z.boolean().optional(),
      leaderboardHidden: z.boolean().optional(),
      challengeEmail: z.boolean().optional(),
      avatarSource: z.enum(["github", "generated"]).optional(),
      showGithub: z.boolean().optional(),
      learningCheck: z.object({ pre: LearningScore.optional(), post: LearningScore.optional() }).optional(),
    })
    .optional(),
});

export async function PATCH(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = Patch.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request");
  const { handle, aiUsage, avatarSeed, settings } = body.data;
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
      ...(avatarSeed !== undefined ? { avatarSeed } : {}),
      ...(settings
        ? {
            settings: {
              ...(user.settings ?? {}),
              ...settings,
              ...(settings.learningCheck ? { learningCheck: { ...(user.settings?.learningCheck ?? {}), ...settings.learningCheck } } : {}),
            },
          }
        : {}),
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
    d.delete(schema.userBadges).where(eq(schema.userBadges.userId, user.id)),
    d.delete(schema.certificates).where(eq(schema.certificates.userId, user.id)),
    d.delete(schema.examAttempts).where(eq(schema.examAttempts.userId, user.id)),
    d.delete(schema.dailyResults).where(eq(schema.dailyResults.userId, user.id)),
    d.delete(schema.gauntletRuns).where(eq(schema.gauntletRuns.userId, user.id)),
    d.delete(schema.drillStats).where(eq(schema.drillStats.userId, user.id)),
    d.delete(schema.xpEvents).where(eq(schema.xpEvents.userId, user.id)),
    d.delete(schema.challengeEntries).where(eq(schema.challengeEntries.userId, user.id)),
    d.delete(schema.emailSends).where(eq(schema.emailSends.userId, user.id)),
    d.delete(schema.reports).where(eq(schema.reports.userId, user.id)),
    d.delete(schema.districtWaitlist).where(eq(schema.districtWaitlist.email, user.email)),
    d.delete(schema.waitlist).where(eq(schema.waitlist.email, user.email)),
    d.delete(schema.session).where(eq(schema.session.userId, user.id)),
    d.delete(schema.account).where(eq(schema.account.userId, user.id)),
    d.delete(schema.user).where(eq(schema.user.id, user.id)),
  ]);
  await purgeProfile(user.handle);
  const jar = await cookies();
  for (const c of jar.getAll()) if (c.name.includes("uh.session")) jar.delete(c.name);
  return json({ ok: true });
}
