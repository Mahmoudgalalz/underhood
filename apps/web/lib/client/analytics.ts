"use client";
/**
 * PostHog capture without the SDK: one keepalive POST per event, no cookies, no autocapture, no
 * session replay. A no-op until NEXT_PUBLIC_POSTHOG_KEY is set (and always outside the browser).
 *
 * Consent (docs/ANALYTICS.md): cookieless by default. Without consent the distinct id is a random
 * id in sessionStorage that dies with the tab, and PostHog is told not to build a person profile.
 * Only after the player allows it (consent banner, or Settings) do we keep a persistent id in
 * localStorage, and use the account id once signed in. Storing the choice itself is necessary.
 */
const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";
export const CONSENT_KEY = "underhood.consent";
const PERSISTENT_ID = "underhood.analyticsId";
const SESSION_ID = "underhood.sid";
let userId: string | null = null;

export type Consent = "granted" | "denied";

export function getConsent(): Consent | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

/** Records the choice. Denying also forgets any persistent id kept before. */
export function setConsent(v: Consent) {
  try {
    localStorage.setItem(CONSENT_KEY, v);
    if (v === "denied") localStorage.removeItem(PERSISTENT_ID);
  } catch {}
  track("consent_set", { analytics: v === "granted" });
}

/** Whether the consent banner still needs an answer (and there's something to consent to). */
export const consentPending = () => getConsent() === null && (!!KEY || process.env.NEXT_PUBLIC_APP_ENV !== "production");

export function identify(id: string | null) {
  userId = id;
}

function stored(storage: Storage, key: string) {
  let id = storage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    storage.setItem(key, id);
  }
  return id;
}

function distinctId(granted: boolean) {
  try {
    if (granted) return userId ?? stored(localStorage, PERSISTENT_ID);
    return stored(sessionStorage, SESSION_ID);
  } catch {
    return "anonymous";
  }
}

export type AnalyticsEvent =
  | "landing_viewed"
  | "cta_clicked"
  | "spot_the_bug_answered"
  | "waitlist_joined"
  | "district_waitlist_joined"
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
  | "postmortem_written"
  | "oncall_answered"
  | "mission_abandoned"
  | "phase_timed"
  | "energy_spent"
  | "hint_used"
  | "review_correct"
  | "daily_answered"
  | "daily_shared"
  | "gauntlet_finished"
  // challenge_viewed { challenge, kind, phase } · challenge_started { challenge, kind, attempt } · challenge_submitted { challenge, score, max, ms, over }
  | "challenge_viewed"
  | "challenge_started"
  | "challenge_submitted"
  // drill_answered { correct, difficulty } · exam_started · exam_submitted { score, passed }
  | "drill_answered"
  | "exam_started"
  | "exam_submitted"
  | "learning_check_answered"
  | "data_exported"
  | "report_sent"
  | "consent_set"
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
  const granted = getConsent() === "granted";
  const body = JSON.stringify({
    api_key: KEY,
    event,
    distinct_id: distinctId(granted),
    properties: {
      ...properties,
      $current_url: location.origin + location.pathname,
      $pathname: location.pathname,
      app_env: process.env.NEXT_PUBLIC_APP_ENV,
      consent: granted,
      // No person profile without consent: events stay anonymous and unlinked across sessions.
      ...(granted ? {} : { $process_person_profile: false }),
    },
    timestamp: new Date().toISOString(),
  });
  fetch(`${HOST}/capture/`, { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
}

/* --------------------------------------------------------------- typed helpers */
// Mission-screen events. `mission` is the mission id; phases are the driver's phase names.
type Phase = string;

export const missionAbandoned = (mission: string, phase: Phase) => track("mission_abandoned", { mission, phase });
export const phaseTimed = (mission: string, phase: Phase, ms: number) => track("phase_timed", { mission, phase, ms: Math.round(ms) });
export const energySpent = (mission: string, action: "generate" | "why" | "hint" | "rebrief" | (string & {}), amount: number) =>
  track("energy_spent", { mission, action, amount });
export const hintUsed = (mission: string) => track("hint_used", { mission });
export const reviewCorrect = (mission: string, flaw_category: string | null, correct: boolean) => track("review_correct", { mission, flaw_category, correct });
export const learningCheckAnswered = (when: "pre" | "post", score: number) => track("learning_check_answered", { when, score });
export const reportSent = (props: { page: string; has_attempt: boolean; signed_in: boolean }) => track("report_sent", props);
