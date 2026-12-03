"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { track } from "@/lib/client/analytics";
import { getTurnstileToken } from "@/lib/client/turnstile";
import { Wordmark } from "../shell/Wordmark";
import { buttonClass } from "../ui/Button";
import { cx } from "../ui/cx";
import { ShiftHud } from "./shift";

/** Fires landing_viewed once per page view, with `ref` from the URL (?ref=badge, ?ref=daily...). */
export function LandingViewed() {
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    track("landing_viewed", {
      ref: q.get("ref")?.slice(0, 40) || undefined,
      utm_source: q.get("utm_source")?.slice(0, 40) || undefined,
      referrer: document.referrer ? new URL(document.referrer).hostname : undefined,
    });
  }, []);
  return null;
}

/**
 * The main call to action. At 1024 px and up it starts mission 0; below that (gameplay is
 * desktop-only) it says so and offers to copy the link for later.
 */
export function PlayCta({ location, label = "Play the first mission", size = "lg" }: { location: string; label?: string; size?: "sm" | "lg" }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Link href="/play/intro" onClick={() => track("cta_clicked", { location })} className={buttonClass("primary", size, "max-md:hidden")}>
        {label} <span aria-hidden>→</span>
      </Link>
      <span className={cx("inline-flex flex-wrap items-center gap-2 md:hidden")}>
        <span className={buttonClass("primary", size, "pointer-events-none")}>Play on desktop</span>
        <button
          type="button"
          className={buttonClass("secondary", size)}
          onClick={() => {
            track("cta_clicked", { location, action: "copy_link" });
            navigator.clipboard?.writeText(window.location.origin).then(() => setCopied(true), () => {});
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
      </span>
    </>
  );
}

/** Sticky glass nav carrying the shift HUD: rank, XP to Builder and the main call to action. */
export function LandingNav() {
  return (
    <header className="sticky top-0 z-[var(--uh-z-nav)] h-16 border-b border-border-default bg-bg-base/88 backdrop-blur-[10px]">
      <nav className="mx-auto flex h-full max-w-[1200px] items-center gap-6 px-6 max-sm:gap-3 max-sm:px-4" aria-label="Main">
        <Wordmark size={22} />
        <div className="ml-3 flex gap-5 max-lg:hidden">
          {[
            ["#how", "How it works"],
            ["#bug", "Spot the bug"],
            ["#city", "The city"],
            ["#teams", "For teams"],
          ].map(([href, label]) => (
            <a key={href} href={href} className="text-[14px] font-medium text-text-secondary transition-colors hover:text-text-primary">
              {label}
            </a>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-3">
          <ShiftHud />
          <Link href="/signin" className={buttonClass("ghost", "sm", "max-sm:hidden")}>
            Sign in
          </Link>
          <Link href="/play/intro" onClick={() => track("cta_clicked", { location: "nav" })} className={buttonClass("primary", "sm", "max-md:hidden")}>
            Play free
          </Link>
        </div>
      </nav>
    </header>
  );
}

/** Teams waitlist: Turnstile-checked, stored in D1. */
const TEAM_SIZES = ["1", "2-10", "11-50", "51-200", "200+"] as const;
const ROLES = [
  ["manager", "Engineering manager"],
  ["lead", "Tech lead"],
  ["developer", "Developer"],
  ["educator", "Educator or bootcamp"],
  ["other", "Something else"],
] as const;
const select =
  "h-11 w-full rounded-md border border-border-strong bg-bg-base px-3 text-[15px] text-text-primary focus:border-brand-amber focus:outline-none";

export function Waitlist() {
  const [email, setEmail] = useState("");
  const [teamSize, setTeamSize] = useState("");
  const [role, setRole] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    try {
      const turnstileToken = await getTurnstileToken();
      const r = await fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, teamSize: teamSize || undefined, role: role || undefined, turnstileToken }) });
      if (!r.ok) {
        const b = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(b?.error?.message ?? (r.status === 429 ? "Too many tries. Wait a minute." : "Something went wrong. Try again."));
      }
      setState("done");
      track("waitlist_joined", { team_size: teamSize || undefined, role: role || undefined });
    } catch (err) {
      setState("error");
      setMsg((err as Error).message);
    }
  }
  if (state === "done")
    return (
      <p className="text-status-success" role="status">
        <span aria-hidden>✓ </span>You&apos;re on the list. We&apos;ll write when team accounts open.
      </p>
    );
  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5">
      <div className="grid grid-cols-2 gap-2.5 max-sm:grid-cols-1">
        <label className="text-small text-text-secondary">
          <span className="mb-1 block">Team size (optional)</span>
          <select value={teamSize} onChange={(e) => setTeamSize(e.target.value)} className={select}>
            <option value="">Choose</option>
            {TEAM_SIZES.map((t) => (
              <option key={t} value={t}>
                {t === "1" ? "Just me" : `${t} people`}
              </option>
            ))}
          </select>
        </label>
        <label className="text-small text-text-secondary">
          <span className="mb-1 block">Your role (optional)</span>
          <select value={role} onChange={(e) => setRole(e.target.value)} className={select}>
            <option value="">Choose</option>
            {ROLES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="text-small font-semibold" htmlFor="wl-email">
        Work email
      </label>
      <div className="flex flex-wrap gap-2.5">
        <input
          id="wl-email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-describedby="wl-msg"
          className="h-12 min-w-0 flex-[1_1_220px] rounded-md border border-border-strong bg-bg-base px-3.5 text-[16px] placeholder:text-text-subtle focus:border-brand-amber focus:outline-none"
        />
        <button type="submit" disabled={state === "sending"} className={buttonClass("primary", "md", "h-12")}>
          {state === "sending" ? "Joining…" : "Join waitlist"}
        </button>
      </div>
      <p id="wl-msg" className={cx("text-small", state === "error" ? "text-status-incident" : "text-text-subtle")} role={state === "error" ? "alert" : undefined}>
        {state === "error" ? msg : "One email when team accounts open. Nothing else."}
      </p>
    </form>
  );
}
