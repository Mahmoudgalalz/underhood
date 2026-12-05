"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { recordRef, track } from "@/lib/client/analytics";
import { getTurnstileToken } from "@/lib/client/turnstile";
import { Wordmark } from "../shell/Wordmark";
import { buttonClass } from "../ui/Button";
import { cx } from "../ui/cx";

/** Fires landing_viewed once per page view, with `ref` from the URL (?ref=badge, ?ref=daily...). */
export function LandingViewed() {
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    track("landing_viewed", {
      ref: recordRef(),
      utm_source: q.get("utm_source")?.slice(0, 40) || undefined,
      referrer: document.referrer ? new URL(document.referrer).hostname : undefined,
    });
  }, []);
  return null;
}

/**
 * The main call to action. On desktop it starts mission 0; on small screens (gameplay is
 * desktop-only) it opens today's Daily Diff, which works on a phone, and offers to copy the link.
 */
export function PlayCta({ location, label = "Play the first mission", size = "lg" }: { location: string; label?: string; size?: "sm" | "lg" }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Link href="/play/intro" onClick={() => track("cta_clicked", { location })} className={buttonClass("primary", size, "max-lg:hidden")}>
        {label} <span aria-hidden>→</span>
      </Link>
      <span className={cx("inline-flex flex-wrap items-center gap-2 lg:hidden")}>
        <Link href="/daily" onClick={() => track("cta_clicked", { location, action: "daily" })} className={buttonClass("primary", size)}>
          Play today&apos;s Daily Diff
        </Link>
        <button
          type="button"
          className={buttonClass("secondary", size)}
          onClick={() => {
            track("cta_clicked", { location, action: "copy_link" });
            navigator.clipboard?.writeText(window.location.origin).then(() => setCopied(true), () => {});
          }}
        >
          {copied ? "Copied" : "Copy link for desktop"}
        </button>
      </span>
    </>
  );
}

const NAV_LINKS = [
  ["#arcade", "Warm-ups"],
  ["#weekly", "Weekly challenge"],
  ["#mega", "Mega missions"],
  ["#board", "Leaderboard"],
] as const;

/** Sticky nav: section anchors (hidden on small screens), Sign in and Play free. */
export function LandingNav() {
  return (
    <header className="sticky top-0 z-[var(--uh-z-nav)] h-16 border-b border-border-default bg-bg-base/90 backdrop-blur-[10px]">
      <nav className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-6 px-10 max-md:px-5" aria-label="Main">
        <Wordmark size={22} />
        <div className="flex items-center gap-7 max-md:hidden">
          {NAV_LINKS.map(([href, label]) => (
            <a key={href} href={href} className="text-[13px] font-medium text-text-secondary transition-colors hover:text-text-primary">
              {label}
            </a>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Link href="/signin" className={buttonClass("ghost", "sm")}>
            Sign in
          </Link>
          {/* Missions are desktop-only, so on small screens "Play free" goes to the warm-ups, which work on a phone. */}
          <Link href="/play/intro" onClick={() => track("cta_clicked", { location: "nav" })} className={buttonClass("primary", "sm", "max-lg:hidden")}>
            Play free
          </Link>
          <a href="#arcade" onClick={() => track("cta_clicked", { location: "nav", action: "warmups" })} className={buttonClass("primary", "sm", "lg:hidden")}>
            Play free
          </a>
        </div>
      </nav>
    </header>
  );
}

/** The waitlist (/api/waitlist): email only, Turnstile-checked, stored in D1. Copy is per use. */
export function Waitlist({
  id,
  label,
  button,
  hint,
  done,
  source,
}: {
  id: string;
  label: string;
  button: string;
  hint: string;
  done: string;
  /** Analytics only: which form this was. */
  source: string;
}) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    try {
      const turnstileToken = await getTurnstileToken();
      const r = await fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, turnstileToken }) });
      if (!r.ok) {
        const b = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(b?.error?.message ?? (r.status === 429 ? "Too many tries. Wait a minute." : "Something went wrong. Try again."));
      }
      setState("done");
      track("waitlist_joined", { source });
    } catch (err) {
      setState("error");
      setMsg((err as Error).message);
    }
  }
  if (state === "done")
    return (
      <p className="text-status-success" role="status">
        <span aria-hidden>✓ </span>
        {done}
      </p>
    );
  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5">
      <label className="text-small font-semibold" htmlFor={`${id}-email`}>
        {label}
      </label>
      <div className="flex flex-wrap gap-2.5">
        <input
          id={`${id}-email`}
          type="email"
          required
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-describedby={`${id}-msg`}
          className="h-12 min-w-0 flex-[1_1_220px] rounded-md border border-border-strong bg-bg-base px-3.5 text-[16px] placeholder:text-text-subtle focus:border-brand-amber focus:outline-none"
        />
        <button type="submit" disabled={state === "sending"} className={buttonClass("primary", "md", "h-12")}>
          {state === "sending" ? "Joining…" : button}
        </button>
      </div>
      <p id={`${id}-msg`} className={cx("text-small", state === "error" ? "text-status-incident" : "text-text-subtle")} role={state === "error" ? "alert" : undefined}>
        {state === "error" ? msg : hint}
      </p>
    </form>
  );
}
