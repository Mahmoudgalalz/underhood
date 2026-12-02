// Bindings declared in wrangler.jsonc. Regenerate with `pnpm --filter @underhood/web cf-typegen` if you add one.
interface CloudflareEnv {
  ASSETS: Fetcher;
  DB: D1Database;
  AI?: Ai; // absent in local dev
  RATE_LIMITER: RateLimit;
  APP_ENV: "local" | "staging" | "production";
  APP_URL: string;
  AI_GATEWAY_ID: string;
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: string;
  NEXT_PUBLIC_POSTHOG_KEY: string;
  EMAIL_FROM: string;
  // secrets (wrangler secret put / .dev.vars)
  BETTER_AUTH_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  RESEND_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
}
