"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { api, ApiError } from "@/lib/client/api";
import { fetchMe, useMe } from "@/lib/client/me";
import { track } from "@/lib/client/analytics";
import { Button } from "@/components/ui/Button";
import { Cube } from "@/components/ui/Cube";
import { cx } from "@/components/ui/cx";

const AI_USAGE = [
  { id: "daily", label: "Daily in my editor" },
  { id: "sometimes", label: "Sometimes" },
  { id: "rarely", label: "Rarely" },
] as const;
type Check = { state: "idle" | "checking" | "ok" | "bad"; reason?: string; suggestions?: string[] };

/** The suggested handle: the current one, else the GitHub username, else the email's local part. */
function prefill(email: string, current: string | null, githubLogin?: string) {
  if (current) return current;
  return (githubLogin ?? email.split("@")[0]!).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 20);
}

export function WelcomeClient() {
  const router = useRouter();
  const { me } = useMe();
  const [handle, setHandle] = useState("");
  const [check, setCheck] = useState<Check>({ state: "idle" });
  const [ai, setAi] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!me) return;
    if (!me.user) return router.replace("/signin?next=/welcome");
    setHandle((h) => h || prefill(me.user!.email, me.user!.handle, me.user!.github?.login));
    // A new account lands here exactly once (no handle yet): that is the completed sign-up.
    if (!me.user.handle) {
      try {
        if (!sessionStorage.getItem("uh.signupDone")) {
          track("signup_completed", { method: sessionStorage.getItem("uh.signupMethod") ?? "unknown" });
          sessionStorage.setItem("uh.signupDone", "1");
        }
      } catch {}
    }
  }, [me, router]);

  // Live check after a 300 ms pause.
  useEffect(() => {
    if (!handle) return setCheck({ state: "idle" });
    setCheck({ state: "checking" });
    const t = setTimeout(async () => {
      try {
        const r = await api<{ available: boolean; reason?: string; suggestions?: string[] }>(`/api/handles/${encodeURIComponent(handle)}`);
        setCheck(r.available ? { state: "ok" } : { state: "bad", reason: r.reason, suggestions: r.suggestions });
      } catch {
        setCheck({ state: "idle" });
      }
    }, 300);
    return () => clearTimeout(t);
  }, [handle]);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api("/api/me", { method: "PATCH", json: { handle, ...(ai ? { aiUsage: ai } : {}) } });
      track("welcome_completed", { ai_usage: ai ?? "skipped" });
      await fetchMe(true);
      router.push("/city");
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Couldn't save that. Try again.");
      setBusy(false);
    }
  }

  if (!me?.user) return <Cube size={48} pulse label="Loading" />;
  return (
    <form onSubmit={start} className="w-[440px] max-w-full space-y-6 rounded-lg border border-border-default bg-bg-raised p-8">
      <div>
        <h1 className="font-display text-display-sm font-semibold">Welcome to the city</h1>
        <p className="mt-1 text-text-secondary">{me.merged ? "Your first shift is saved. " : ""}Pick the name on your badge.</p>
      </div>
      <div>
        <label htmlFor="handle" className="mb-1 block text-small font-semibold">
          Handle
        </label>
        <div className="relative">
          <input
            id="handle"
            value={handle}
            onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20))}
            autoFocus
            autoComplete="username"
            aria-describedby="handle-status"
            className={cx("h-12 w-full rounded-md border bg-bg-base px-3 pr-10 font-mono", check.state === "bad" ? "border-status-incident" : "border-border-strong")}
          />
          <span className="absolute top-1/2 right-3 -translate-y-1/2" aria-hidden>
            {check.state === "checking" && <Cube size={16} pulse label="" />}
            {check.state === "ok" && <Check size={18} className="text-status-success" />}
            {check.state === "bad" && <X size={18} className="text-status-incident" />}
          </span>
        </div>
        <p id="handle-status" className="mt-1 min-h-5 text-small" aria-live="polite">
          {check.state === "ok" && <span className="text-status-success">underhood.kroking.dev/u/{handle} is yours.</span>}
          {check.state === "bad" && <span className="text-status-incident">{check.reason}</span>}
          {check.state !== "bad" && check.state !== "ok" && <span className="text-text-subtle">3–20 characters: a–z, 0–9 and -.</span>}
        </p>
        {check.state === "bad" && !!check.suggestions?.length && (
          <div className="mt-2 flex flex-wrap gap-2">
            {check.suggestions.map((s) => (
              <button key={s} type="button" onClick={() => setHandle(s)} className="rounded-full border border-border-strong px-3 py-1 font-mono text-small hover:bg-bg-surface">
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
      <fieldset>
        <legend className="mb-2 text-small font-semibold">
          How do you use AI for code today? <span className="font-normal text-text-subtle">(optional)</span>
        </legend>
        <div className="flex flex-wrap gap-2" role="radiogroup">
          {AI_USAGE.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={ai === o.id}
              onClick={() => setAi(ai === o.id ? null : o.id)}
              className={cx("rounded-full border px-3 py-1.5 text-small", ai === o.id ? "border-brand-amber bg-brand-amber/8 text-text-primary" : "border-border-strong text-text-secondary hover:text-text-primary")}
            >
              {o.label}
            </button>
          ))}
        </div>
      </fieldset>
      {err && <p className="text-small text-status-incident">{err}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={check.state !== "ok" || busy}>
        Start your shift
      </Button>
    </form>
  );
}
