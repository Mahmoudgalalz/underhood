"use client";
/**
 * PostHog capture without the SDK: one keepalive POST per event, no cookies, no autocapture, no
 * session replay. A no-op until NEXT_PUBLIC_POSTHOG_KEY is set (and always outside the browser).
 * The distinct id is the signed-in user id once known, otherwise the guest id.
 */
const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";
let userId: string | null = null;

export function identify(id: string | null) {
  userId = id;
}

function distinctId() {
  if (userId) return userId;
  try {
    let id = localStorage.getItem("underhood.guestId");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("underhood.guestId", id);
    }
    return id;
  } catch {
    return "anonymous";
  }
}

export type AnalyticsEvent =
  | "landing_viewed"
  | "cta_clicked"
  | "spot_the_bug_answered"
  | "waitlist_joined"
  | "landing_objective_completed"
  | "signup_prompt_shown"
  | "signup_method_chosen"
  | "magic_link_sent"
  | "signup_completed"
  | "guest_merged"
  | "welcome_completed"
  | "mission_started"
  | "phase_completed"
  | "patch_verdict"
  | "incident_fired"
  | "incident_traced"
  | "license_earned"
  | "badge_earned"
  | "badge_shared"
  | "cert_added_to_linkedin"
  | "verify_page_viewed";

const REF_KEY = "underhood.ref";
/**
 * Remembers where a visitor first came from (`?ref=badge` on shared badge, license and
 * certificate links) and returns it. Every later event carries it, so signups from shared links
 * can be counted.
 */
export function recordRef(): string | undefined {
  try {
    const ref = new URLSearchParams(location.search).get("ref")?.slice(0, 32);
    if (ref && !localStorage.getItem(REF_KEY)) localStorage.setItem(REF_KEY, ref);
    return ref ?? undefined;
  } catch {
    return undefined;
  }
}
function storedRef() {
  try {
    return localStorage.getItem(REF_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function track(event: AnalyticsEvent, properties: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const firstRef = storedRef();
  if (firstRef && properties.first_ref === undefined) properties = { ...properties, first_ref: firstRef };
  if (!KEY) {
    if (process.env.NEXT_PUBLIC_APP_ENV !== "production") console.debug("[analytics]", event, properties);
    return;
  }
  const body = JSON.stringify({
    api_key: KEY,
    event,
    distinct_id: distinctId(),
    properties: { ...properties, $current_url: location.href, $pathname: location.pathname, app_env: process.env.NEXT_PUBLIC_APP_ENV },
    timestamp: new Date().toISOString(),
  });
  fetch(`${HOST}/capture/`, { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
}
