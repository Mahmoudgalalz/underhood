"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/client/analytics";
import { getTurnstileToken } from "@/lib/client/turnstile";
import { Wordmark } from "../shell/Wordmark";
import { buttonClass } from "../ui/Button";
import { cx } from "../ui/cx";

const HeroScene = dynamic(() => import("./HeroScene"), { ssr: false });

/** Fires landing_viewed once per page view. */
export function LandingViewed() {
  useEffect(() => track("landing_viewed", { referrer: document.referrer || undefined }), []);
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

/** Sticky nav: transparent over the hero, then a blurred bar after 24 px of scroll. */
export function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header
      className={cx(
        "fixed inset-x-0 top-0 z-[var(--uh-z-nav)] h-16 border-b transition-[background-color,border-color] duration-[var(--uh-duration-panel)]",
        scrolled ? "border-border-default bg-bg-base/80 backdrop-blur-md" : "border-transparent bg-transparent",
      )}
    >
      <nav className="mx-auto flex h-full max-w-[1200px] items-center gap-6 px-6" aria-label="Main">
        <div className="mr-auto">
          <Wordmark size={22} />
        </div>
        <a href="#how" className="text-small text-text-secondary hover:text-text-primary max-sm:hidden">
          How it works
        </a>
        <a href="#city" className="text-small text-text-secondary hover:text-text-primary max-sm:hidden">
          The city
        </a>
        <a href="#teams" className="text-small text-text-secondary hover:text-text-primary max-sm:hidden">
          For teams
        </a>
        <Link href="/signin" className={buttonClass("ghost", "sm")}>
          Sign in
        </Link>
        <Link href="/play/intro" onClick={() => track("cta_clicked", { location: "nav" })} className={buttonClass("primary", "sm", "max-md:hidden")}>
          Play free
        </Link>
      </nav>
    </header>
  );
}

/** The live scene replaces the poster only on wide screens with WebGL2 and motion allowed. */
export function HeroArt({ poster }: { poster: React.ReactNode }) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)").matches;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";
    const gl = !!document.createElement("canvas").getContext("webgl2");
    if (!wide || still || !gl) return;
    // After first paint and idle, so the scene never competes with LCP.
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
    idle(() => setLive(true));
  }, []);
  return (
    <div className="absolute inset-0" aria-hidden>
      <div className={cx("absolute inset-0 transition-opacity duration-700", live ? "opacity-0" : "opacity-100")}>{poster}</div>
      {live && (
        <div className="absolute inset-0 motion-safe:animate-[uh-in_900ms_var(--ease-ui)]">
          <HeroScene />
        </div>
      )}
    </div>
  );
}

/** How it works: five phase cards; the active one walks along as the section scrolls into view. */
export function Steps({ steps }: { steps: { name: string; line: string }[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let t: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(([e]) => {
      clearInterval(t);
      if (e?.isIntersecting && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) t = setInterval(() => setActive((a) => (a + 1) % steps.length), 2200);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      clearInterval(t);
    };
  }, [steps.length]);
  return (
    <ol ref={ref} className="grid grid-cols-5 gap-4 max-md:grid-cols-2 max-sm:grid-cols-1">
      {steps.map((s, i) => (
        <li
          key={s.name}
          onMouseEnter={() => setActive(i)}
          className={cx(
            "rounded-lg border bg-bg-surface p-4 transition-colors duration-[var(--uh-duration-panel)]",
            i === active ? "border-brand-amber" : "border-border-default",
          )}
        >
          <p className="font-mono text-[11px] text-brand-amber">{String(i + 1).padStart(2, "0")}</p>
          <p className="mt-3 font-semibold">{s.name}</p>
          <p className="mt-1 text-small text-text-secondary">{s.line}</p>
        </li>
      ))}
    </ol>
  );
}

const DIFF: { n: number; code: string; added?: boolean }[] = [
  { n: 1, code: "export async function fetchWithRetry(url) {" },
  { n: 2, code: "  let attempt = 0;" },
  { n: 3, code: "  while (true) {", added: true },
  { n: 4, code: "    try {" },
  { n: 5, code: "      return await api.get(url);" },
  { n: 6, code: "    } catch (err) {" },
  { n: 7, code: "      attempt++;", added: true },
  { n: 8, code: "      await sleep(2 ** attempt * 100);", added: true },
  { n: 9, code: "    }" },
  { n: 10, code: "  }" },
];
const FLAW = 3;

/** The hook: one diff, one flaw, entirely in the browser. Two wrong tries, then the reveal. */
export function SpotTheBug() {
  const [tries, setTries] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [state, setState] = useState<"open" | "wrong" | "right" | "revealed">("open");
  const done = state === "right" || state === "revealed";
  function pick(n: number) {
    if (done) return;
    const t = tries + 1;
    setTries(t);
    setPicked(n);
    if (n === FLAW) {
      setState("right");
      track("spot_the_bug_answered", { correct: true, tries: t });
    } else if (t >= 3) {
      setState("revealed");
      track("spot_the_bug_answered", { correct: false, tries: t });
    } else setState("wrong");
  }
  return (
    <div className="rounded-lg border border-echo-violet/60 bg-bg-surface">
      <p className="flex items-center gap-2 border-b border-border-default px-4 py-3 font-mono text-small text-echo-violet">
        <span className="size-2.5 rounded-full bg-echo-violet" aria-hidden />
        echo · done. patched the retry loop. ship it?
      </p>
      <div role="group" aria-label="Diff. Click the line you wouldn't ship." className="overflow-x-auto py-2 font-mono text-[13px] leading-[22px]">
        {DIFF.map((l) => {
          const flagged = done && l.n === FLAW;
          const miss = state === "wrong" && picked === l.n;
          return (
            <button
              key={l.n}
              type="button"
              onClick={() => pick(l.n)}
              disabled={done}
              aria-label={`Line ${l.n}: ${l.code.trim()}`}
              className={cx(
                "flex w-full min-w-max items-center gap-3 px-4 text-left whitespace-pre transition-colors",
                flagged ? "bg-brand-amber/12 outline outline-1 -outline-offset-1 outline-brand-amber" : l.added ? "bg-status-success/8" : "",
                miss && "bg-status-incident/12",
                !done && "hover:bg-bg-raised",
              )}
            >
              <span className={cx("w-3", l.added ? "text-status-success" : "text-transparent")}>+</span>
              <span className="w-5 text-right text-text-muted">{l.n}</span>
              <span className={flagged ? "text-brand-amber" : "text-text-primary"}>{l.code}</span>
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="px-4 pb-4">
        {state === "wrong" && <p className="text-small text-status-incident">Not that one. Try again.</p>}
        {done && (
          <div className="rounded-md border-l-2 border-brand-amber bg-bg-raised p-3 text-small">
            <p>
              <span className="font-semibold text-brand-amber">{state === "right" ? "Good catch." : "Here it is."}</span> The loop never gives up: a dead
              service gets retried forever, and every client does it in sync. It needs a cap and jitter.
            </p>
            <Link href="/play/intro" onClick={() => track("cta_clicked", { location: "spot_the_bug" })} className="mt-2 inline-block text-brand-amber hover:underline">
              There are 9 more like this. Play the first mission →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

/** Teams waitlist: Turnstile-checked, stored in D1. */
export function Waitlist() {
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
      track("waitlist_joined");
    } catch (err) {
      setState("error");
      setMsg((err as Error).message);
    }
  }
  if (state === "done") return <p className="text-status-success" role="status">You&apos;re on the list. We&apos;ll write when team accounts open.</p>;
  return (
    <form onSubmit={submit} className="flex w-full max-w-[460px] flex-col gap-2">
      <div className="flex gap-3 max-sm:flex-col">
        <label className="sr-only" htmlFor="wl-email">
          Work email
        </label>
        <input
          id="wl-email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-10 flex-1 rounded-md border border-border-default bg-bg-base px-3 placeholder:text-text-muted focus:border-brand-amber focus:outline-none"
        />
        <button type="submit" disabled={state === "sending"} className={buttonClass("primary", "md")}>
          {state === "sending" ? "Joining…" : "Join waitlist"}
        </button>
      </div>
      {state === "error" && (
        <p className="text-small text-status-incident" role="alert">
          {msg}
        </p>
      )}
    </form>
  );
}
