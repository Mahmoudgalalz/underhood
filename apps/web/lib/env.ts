import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@underhood/db";

/** Bindings for the current request (Route Handlers and server components only). */
export function cf() {
  return getCloudflareContext().env as CloudflareEnv;
}

export function db() {
  return getDb(cf().DB);
}

/** Build-time environment, baked into static pages by scripts/deploy.sh. */
export const PUBLIC_APP_ENV = (process.env.NEXT_PUBLIC_APP_ENV ?? "local") as "local" | "staging" | "production";
