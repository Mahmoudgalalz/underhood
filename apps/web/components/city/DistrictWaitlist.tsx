"use client";
import { useState } from "react";
import { districts } from "@underhood/content";
import { api, ApiError } from "@/lib/client/api";
import { track } from "@/lib/client/analytics";
import { getTurnstileToken } from "@/lib/client/turnstile";
import { buttonClass } from "../ui/Button";
import { cx } from "../ui/cx";

/** The first closed district after the open one: the one that opens next. */
export const nextDistrict = (() => {
  const lastOpen = Math.max(-1, ...districts.filter((d) => d.isOpen).map((d) => d.sortOrder));
  const closed = [...districts].filter((d) => !d.isOpen).sort((a, b) => a.sortOrder - b.sortOrder);
  return closed.find((d) => d.sortOrder > lastOpen) ?? closed[0];
})();

/**
 * "Next district opens": signed-in players join with one click (their account email); guests type
 * an email and pass an invisible Turnstile check. Writes district_waitlist.
 */
export function DistrictWaitlist({ districtId = nextDistrict?.id ?? "harbor", signedInEmail, location }: { districtId?: string; signedInEmail?: string | null; location: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  const name = districts.find((d) => d.id === districtId)?.name ?? "The next district";
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    try {
      const turnstileToken = signedInEmail ? undefined : await getTurnstileToken();
      await api("/api/district-waitlist", { json: { districtId, email: signedInEmail ? undefined : email, turnstileToken } });
      track("district_waitlist_joined", { district: districtId, location, signed_in: !!signedInEmail });
      setState("done");
    } catch (x) {
      setState("error");
      setMsg(x instanceof ApiError ? x.message : "Something went wrong. Try again.");
    }
  }
  if (state === "done")
    return (
      <p role="status" className="text-small text-status-success">
        <span aria-hidden>✓ </span>You&apos;re on the list. One email when {name} opens.
      </p>
    );
  const id = `dw-${location}`;
  return (
    <form onSubmit={submit} className="space-y-2">
      {signedInEmail ? (
        <button type="submit" disabled={state === "sending"} className={buttonClass("secondary", "sm")}>
          {state === "sending" ? "Adding…" : `Email me when ${name} opens`}
        </button>
      ) : (
        <>
          <label htmlFor={id} className="block text-small font-semibold">
            Email me when {name} opens
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={id}
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 min-w-0 flex-[1_1_180px] rounded-md border border-border-strong bg-bg-base px-3 placeholder:text-text-subtle focus:border-brand-amber focus:outline-none"
            />
            <button type="submit" disabled={state === "sending"} className={buttonClass("secondary", "md")}>
              {state === "sending" ? "Adding…" : "Notify me"}
            </button>
          </div>
        </>
      )}
      <p className={cx("text-small", state === "error" ? "text-status-incident" : "text-text-subtle")} role={state === "error" ? "alert" : undefined}>
        {state === "error" ? msg : signedInEmail ? `We'll write to ${signedInEmail}. One email, nothing else.` : "One email when it opens. Nothing else."}
      </p>
    </form>
  );
}
