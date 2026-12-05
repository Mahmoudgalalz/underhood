// Bindings declared in wrangler.jsonc. Regenerate with `pnpm --filter @underhood/web cf-typegen` if you add one.
interface CloudflareEnv {
  ASSETS: Fetcher;
  DB: D1Database;
  RATE_LIMITER: RateLimit;
  APP_ENV: "local" | "staging" | "production";
  APP_URL: string;
  AI_GATEWAY_ID: string;
  /** Cloudflare account id; when set, Claude calls go through AI Gateway AI_GATEWAY_ID. */
  CF_ACCOUNT_ID?: string;
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: string;
  NEXT_PUBLIC_POSTHOG_KEY: string;
  EMAIL_FROM: string;
  /** Comma-separated emails that get the admin area (apps/web/lib/admin.ts), on top of user.role. */
  ADMIN_EMAILS?: string;
  // secrets (wrangler secret put / .dev.vars)
  ANTHROPIC_API_KEY?: string; // absent: grading uses keywords, Echo uses canned lines
  BETTER_AUTH_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  RESEND_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
}
