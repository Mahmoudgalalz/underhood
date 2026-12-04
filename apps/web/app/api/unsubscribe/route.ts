import { setChallengeEmailByToken } from "@/lib/challenge-email";
import { error, json, rateLimited } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * RFC 8058 one-click unsubscribe (the List-Unsubscribe header's target): mail apps POST here
 * with `List-Unsubscribe=One-Click`. The query carries the user id and its signed token.
 * `?on=1` turns challenge emails back on (the "Undo" button on /unsubscribe).
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const u = url.searchParams.get("u") ?? "";
  const t = url.searchParams.get("t") ?? "";
  if (await rateLimited(`unsub:${req.headers.get("cf-connecting-ip") ?? "local"}`)) return error(429, "rate_limited", "Slow down a little.");
  const ok = await setChallengeEmailByToken(u, t, url.searchParams.get("on") === "1");
  if (!ok) return error(400, "bad_link", "That link isn't valid.");
  return json({ ok: true });
}
