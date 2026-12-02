import { cf } from "./env";

/** Verifies a Turnstile token server-side. Local dev and missing secrets use Cloudflare's test secret. */
export async function verifyTurnstile(token: string | undefined, ip: string | null): Promise<boolean> {
  if (!token) return false;
  const secret = cf().TURNSTILE_SECRET_KEY || "1x0000000000000000000000000000000AA";
  const body = new FormData();
  body.append("secret", secret);
  body.append("response", token);
  if (ip) body.append("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    return ((await res.json()) as { success: boolean }).success === true;
  } catch {
    return false;
  }
}
