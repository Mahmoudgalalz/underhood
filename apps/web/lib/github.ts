import "server-only";
import { eq } from "drizzle-orm";
import { schema, type GithubProfile } from "@underhood/db";
import { isGithubAvatar } from "./avatar";
import { db } from "./env";
import { purgeProfile } from "./profile";

const clip = (s: unknown, n: number) => (typeof s === "string" && s.trim() ? s.trim().slice(0, n) : null);
/** Only http(s) links, so a profile can't carry a javascript: URL. */
const site = (s: unknown) => {
  const v = clip(s, 200);
  if (!v) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
};

/**
 * Copy the player's public GitHub profile (login, name, bio, location, site) and photo onto their
 * account. Called from the auth account hooks after every GitHub sign-in, with the token GitHub
 * just issued. Best effort: a failed call leaves the account as it was and never blocks sign-in.
 * The profile isn't a Better Auth user field on purpose: those can be set by the player through
 * /api/auth/update-user, and this one must only ever come from GitHub.
 */
export async function syncGithubProfile(userId: string, accessToken: string | null | undefined) {
  if (!accessToken) return;
  try {
    const r = await fetch("https://api.github.com/user", {
      headers: { authorization: `Bearer ${accessToken}`, accept: "application/vnd.github+json", "user-agent": "underhood" },
    });
    if (!r.ok) return;
    const p = (await r.json()) as Record<string, unknown>;
    const login = clip(p.login, 39);
    if (!login) return;
    const github: GithubProfile = { login, name: clip(p.name, 80), bio: clip(p.bio, 160), location: clip(p.location, 80), blog: site(p.blog), syncedAt: Date.now() };
    const image = typeof p.avatar_url === "string" && isGithubAvatar(p.avatar_url) ? p.avatar_url : undefined;
    const [row] = await db()
      .update(schema.user)
      .set({ github, ...(image ? { image } : {}) })
      .where(eq(schema.user.id, userId))
      .returning({ handle: schema.user.handle });
    await purgeProfile(row?.handle);
  } catch (e) {
    console.error("[github] profile sync failed", e);
  }
}
