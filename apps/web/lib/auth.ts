import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins/magic-link";
import { schema, uuidv7 } from "@underhood/db";
import { cf, db } from "./env";
import { magicLinkEmail, sendEmail } from "./email";
import { syncGithubProfile } from "./github";

/**
 * Better Auth, built per request because the D1 binding is per request. No passwords:
 * magic link (15 min, single use) and GitHub. Sessions: 30-day rolling, 5-minute signed cookie
 * cache so most requests never read the session from D1.
 */
/** `origin` (local only) lets `next dev` on :3000 and `wrangler dev` on :8787 both work. */
export function getAuth(origin?: string) {
  const env = cf();
  const github = env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET;
  return betterAuth({
    appName: "Underhood",
    baseURL: env.APP_ENV === "local" && origin ? origin : env.APP_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db(), {
      provider: "sqlite",
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
    }),
    advanced: {
      database: { generateId: () => uuidv7() },
      useSecureCookies: env.APP_ENV !== "local",
      cookiePrefix: "uh",
    },
    user: {
      additionalFields: {
        handle: { type: "string", required: false, input: false },
        xp: { type: "number", required: false, input: false, defaultValue: 0 },
        rank: { type: "string", required: false, input: false, defaultValue: "intern" },
        completedCount: { type: "number", required: false, input: false, defaultValue: 0 },
        aiUsage: { type: "string", required: false, input: false },
      },
      deleteUser: { enabled: true },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    // Better Auth's own limiter keeps state in memory per isolate; our hour-window limits live in
    // /api/signin/email (D1) and per-minute limits use the Workers Rate Limiting binding.
    rateLimit: { enabled: false },
    socialProviders: github
      ? { github: { clientId: env.GITHUB_CLIENT_ID!, clientSecret: env.GITHUB_CLIENT_SECRET!, scope: ["read:user", "user:email"] } }
      : {},
    // After each GitHub sign-in (account created, or its tokens refreshed), copy the public GitHub
    // profile and photo onto the user. Runs in the sign-in request; failures are logged, not thrown.
    databaseHooks: {
      account: {
        create: { after: async (a) => (a.providerId === "github" ? syncGithubProfile(a.userId, a.accessToken) : undefined) },
        update: { after: async (a) => (a.providerId === "github" ? syncGithubProfile(a.userId, a.accessToken) : undefined) },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 15 * 60,
        sendMagicLink: async ({ email, url }) => sendEmail(email, magicLinkEmail(url)),
      }),
    ],
  });
}
export type Auth = ReturnType<typeof getAuth>;
