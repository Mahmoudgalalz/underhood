"use client";
/**
 * Context for "Report a problem" (components/shell/ReportProblem.tsx). The mission screen tells it
 * which attempt is open, in either of two ways:
 *   1. call setReportAttempt(id) when an attempt starts, and setReportAttempt(null) on unmount, or
 *   2. render any element with data-attempt-id="<id>" (e.g. on the mission screen's root).
 * Without either, on /mission/:id it falls back to the in-progress attempt from /api/me.
 */
declare global {
  interface Window {
    __underhoodAttemptId?: string | null;
  }
}

export function setReportAttempt(id: string | null) {
  if (typeof window !== "undefined") window.__underhoodAttemptId = id;
}

export function currentAttemptId(): string | null {
  if (typeof window === "undefined") return null;
  return window.__underhoodAttemptId ?? document.querySelector<HTMLElement>("[data-attempt-id]")?.dataset.attemptId ?? null;
}
