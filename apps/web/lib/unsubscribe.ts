/**
 * Signed one-click unsubscribe links: no login needed, can't be forged for another player.
 * token = base64url(HMAC-SHA256(secret, "<purpose>:<userId>")). The secret is BETTER_AUTH_SECRET.
 * Pure WebCrypto, so it runs in Workers, Node (tests) and nowhere near the client.
 */
const enc = new TextEncoder();

const b64url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export const UNSUBSCRIBE_PURPOSE = "challenge-email";

async function key(secret: string) {
  if (!secret) throw new Error("unsubscribe: no secret");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

export async function unsubscribeToken(secret: string, userId: string, purpose = UNSUBSCRIBE_PURPOSE): Promise<string> {
  return b64url(await crypto.subtle.sign("HMAC", await key(secret), enc.encode(`${purpose}:${userId}`)));
}

/** Constant-time compare of the expected and given token. */
export async function verifyUnsubscribeToken(secret: string, userId: string, token: string, purpose = UNSUBSCRIBE_PURPOSE): Promise<boolean> {
  if (!userId || !token) return false;
  const want = await unsubscribeToken(secret, userId, purpose);
  if (want.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

export async function unsubscribeUrl(appUrl: string, secret: string, userId: string) {
  const t = await unsubscribeToken(secret, userId);
  return `${appUrl}/unsubscribe?u=${encodeURIComponent(userId)}&t=${t}`;
}
