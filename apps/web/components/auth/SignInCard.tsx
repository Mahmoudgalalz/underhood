"use client";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/client/auth";
import { api } from "@/lib/client/api";
import { guestId } from "@/lib/client/guest";
import { guestSnapshotForUpload } from "@/lib/client/driver";
import { getTurnstileToken } from "@/lib/client/turnstile";
import { track } from "@/lib/client/analytics";

/** Remember how the player chose to sign in, so /welcome can report signup_completed { method }. */
function markMethod(method: "github" | "email") {
  track("signup_method_chosen", { method });
  try {
    sessionStorage.setItem("uh.signupMethod", method);
  } catch {}
}
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";


function GitHubMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden className="fill-current">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

/**
 * The sign-in card (Save your shift / Back on shift): GitHub, or an emailed magic link.
 * 440 px, raised, radius 16, padding 32. Focus goes to the email field when it opens.
 */
export function SignInCard({
  title,
  body,
  onLater,
  callbackURL = "/city",
  className,
  initialError,
}: {
  title: string;
  body?: string;
  onLater?: () => void;
  callbackURL?: string;
  className?: string;
  initialError?: string;
}) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(initialError ?? null);
  const [resendIn, setResendIn] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), [sent]);
  useEffect(() => track("signup_prompt_shown", { trigger: location.pathname }), []);
  useEffect(() => {
    if (!onLater) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onLater();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onLater]);
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const sendLink = async (to: string) => {
    setBusy(true);
    setErr(null);
    try {
      markMethod("email");
      const snapshot = await guestSnapshotForUpload();
      const turnstileToken = await getTurnstileToken();
      await api("/api/signin/email", { json: { email: to, turnstileToken, callbackURL, guest: snapshot ? { guestId: guestId(), snapshot } : undefined } });
      setSent(to);
      track("magic_link_sent");
      setResendIn(30);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const github = async () => {
    setBusy(true);
    setErr(null);
    try {
      markMethod("github");
      const snapshot = await guestSnapshotForUpload();
      if (snapshot) await api("/api/guest/import", { json: { guestId: guestId(), snapshot } });
      await authClient.signIn.social({ provider: "github", callbackURL, newUserCallbackURL: "/welcome", errorCallbackURL: "/signin?error=github" });
    } catch {
      setErr("GitHub didn't sign you in. Try again or use email.");
      setBusy(false);
    }
  };

  return (
    <div className={cx("w-[440px] max-w-full rounded-lg border border-border-default bg-bg-raised p-8", className)}>
      {sent ? (
        <div className="space-y-4" aria-live="polite">
          <h2 className="font-display text-display-sm font-semibold">Check your inbox</h2>
          <p className="text-text-secondary">
            We sent a sign-in link to <span className="font-mono text-text-primary">{sent}</span>. The link works for 15 minutes.
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" disabled={resendIn > 0 || busy} onClick={() => sendLink(sent)}>
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend"}
            </Button>
            <Button variant="ghost" onClick={() => setSent(null)}>
              Use a different email
            </Button>
          </div>
          {err && <p className="text-small text-status-incident">{err}</p>}
        </div>
      ) : (
        <div className="space-y-4">
          <h2 className="font-display text-display-sm font-semibold">{title}</h2>
          {body && <p className="text-text-secondary">{body}</p>}
          <button
            type="button"
            onClick={github}
            disabled={busy}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-md border border-border-strong bg-bg-surface font-semibold hover:bg-bg-base disabled:opacity-40"
          >
            <GitHubMark /> Continue with GitHub
          </button>
          <div className="flex items-center gap-3 text-small text-text-subtle" aria-hidden>
            <span className="h-px flex-1 bg-border-default" /> or <span className="h-px flex-1 bg-border-default" />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (email) sendLink(email);
            }}
            className="space-y-3"
          >
            <label className="sr-only" htmlFor="signin-email">
              Email
            </label>
            <input
              ref={input}
              id="signin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="h-12 w-full rounded-md border border-border-strong bg-bg-base px-3 placeholder:text-text-subtle"
            />
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              Email me a sign-in link
            </Button>
          </form>
          {err && <p className="text-small text-status-incident" role="alert">{err}</p>}
          <p className="text-small text-text-subtle">
            By continuing you agree to the <a href="/terms" className="underline">Terms</a> and <a href="/privacy" className="underline">Privacy Policy</a>.
          </p>
          {onLater && (
            <button type="button" onClick={onLater} className="text-small text-text-secondary underline">
              Later
            </button>
          )}
        </div>
      )}
    </div>
  );
}
