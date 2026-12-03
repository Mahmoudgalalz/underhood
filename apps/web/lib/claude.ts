import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { cf } from "./env";

/**
 * Every AI feature runs on Claude Haiku 5.5: the cheapest current Claude model
 * ($0.10 / $0.50 per million input / output tokens). A grading call is about 1.5K tokens in and
 * 300 out, so roughly $0.0003. Change the model here only.
 */
export const MODEL = "claude-haiku-5-5";

/** Per-request ceiling, so a slow call falls back to keywords instead of stalling a phase. */
const TIMEOUT_MS = 8000;

let cached: { key: string; base: string | undefined; client: Anthropic } | null = null;

/**
 * The Anthropic client for this request, or null when no key is configured (local dev without
 * `.dev.vars`), in which case callers use their offline fallback.
 * With CF_ACCOUNT_ID set, calls go through the AI Gateway named AI_GATEWAY_ID, which adds logs,
 * analytics and caching of identical requests.
 */
export function claude(): Anthropic | null {
  const env = cf();
  const key = env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const base = env.CF_ACCOUNT_ID && env.AI_GATEWAY_ID ? `https://gateway.ai.cloudflare.com/v1/${env.CF_ACCOUNT_ID}/${env.AI_GATEWAY_ID}/anthropic` : undefined;
  if (cached?.key !== key || cached.base !== base) cached = { key, base, client: new Anthropic({ apiKey: key, baseURL: base, timeout: TIMEOUT_MS, maxRetries: 1 }) };
  return cached.client;
}

/** The text of a response, ignoring thinking blocks. */
export function textOf(message: Anthropic.Message) {
  return message.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}

/** Whether Claude is configured for this request (an API key is set). */
export const aiLive = () => !!cf().ANTHROPIC_API_KEY;

/**
 * Every AI feature falls back quietly so a mission never blocks, but a failure should still be
 * visible to whoever runs the server: log the kind and status, never the prompt or the key.
 */
export function logClaudeError(where: string, e: unknown) {
  if (e instanceof Anthropic.APIError) console.warn(`[claude] ${where} failed: ${e.status ?? "network"} ${e.name}: ${e.message.slice(0, 200)}`);
  else console.warn(`[claude] ${where} failed: ${(e as Error)?.name ?? "error"}: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
}
