"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shuffle } from "lucide-react";
import { api, ApiError } from "@/lib/client/api";
import { signOut } from "@/lib/client/auth";
import { fetchMe, useMe, type Me } from "@/lib/client/me";
import { getConsent, setConsent, track } from "@/lib/client/analytics";
import { avatarSeedOf, newAvatarSeed } from "@/lib/avatar";
import { TopBar } from "@/components/shell/TopBar";
import { Avatar } from "@/components/ui/Avatar";
import { Button, buttonClass } from "@/components/ui/Button";
import { Cube } from "@/components/ui/Cube";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/components/ui/cx";

type Settings = NonNullable<Me["user"]>["settings"];

export function SettingsClient() {
  const { me, reload } = useMe();
  const router = useRouter();
  const toast = useToast();
  const [handle, setHandle] = useState("");
  const [del, setDel] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [consent, setConsentState] = useState(false);
  /** A shuffled seed shown before it is saved. */
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => setConsentState(getConsent() === "granted"), []);
  useEffect(() => {
    if (me && !me.user) router.replace("/signin?next=/settings");
    if (me?.user) setHandle(me.user.handle ?? "");
  }, [me, router]);
  if (!me?.user)
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Cube size={48} pulse label="Loading" />
      </div>
    );
  const u = me.user;
  const s: Settings = u.settings ?? {};
  const generated = !u.hasGithubPhoto || s.avatarSource === "generated";

  const save = async (patch: object, msg = "Saved.") => {
    try {
      await api("/api/me", { method: "PATCH", json: patch });
      await reload();
      toast(msg, "success");
      return true;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Couldn't save that.", "incident");
      return false;
    }
  };
  const setting = (k: Exclude<keyof Settings, "learningCheck" | "onCall">, v: boolean | number) => {
    if (k === "reducedMotion") document.documentElement.dataset.motion = v ? "reduce" : "";
    void save({ settings: { [k]: v } });
  };

  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <main className="mx-auto max-w-[640px] space-y-8 px-6 py-10">
        <h1 className="font-display text-display-sm font-semibold">Settings</h1>

        <Section title="Account">
          <p className="text-small text-text-secondary">
            Signed in as <span className="font-mono text-text-primary">{u.email}</span>
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Avatar
              seed={preview ?? avatarSeedOf(u)}
              image={preview || generated ? null : u.avatarImage}
              size={64}
              label={preview ? "New avatar, not saved yet" : "Your avatar"}
              className="border border-border-strong"
            />
            <span className="min-w-[12rem] flex-1">
              <span className="block font-semibold">Picture</span>
              <span className="text-small text-text-secondary">
                Shows on your profile, the top bar and leaderboards.{" "}
                {u.hasGithubPhoto ? "Use your GitHub photo, or a generated avatar you can shuffle." : "Shuffle until you like one, then save it."}
              </span>
            </span>
            {u.hasGithubPhoto && (
              <div role="radiogroup" aria-label="Picture" className="flex rounded-md border border-border-default p-0.5">
                {(["github", "generated"] as const).map((k) => {
                  const on = (k === "generated") === generated;
                  return (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setPreview(null);
                        if (!on) void save({ settings: { avatarSource: k } }, k === "github" ? "Using your GitHub photo." : "Using your generated avatar.");
                      }}
                      className={cx("rounded px-3 py-1.5 text-small", on ? "bg-bg-raised font-semibold text-text-primary" : "text-text-secondary hover:text-text-primary")}
                    >
                      {k === "github" ? "GitHub photo" : "Generated"}
                    </button>
                  );
                })}
              </div>
            )}
            {(generated || !u.hasGithubPhoto) && (
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setPreview(newAvatarSeed())}>
                  <Shuffle size={16} aria-hidden /> Shuffle avatar
                </Button>
                {preview && (
                  <>
                    <Button
                      onClick={async () => {
                        if (await save({ avatarSeed: preview }, "Avatar saved.")) setPreview(null);
                      }}
                    >
                      Save avatar
                    </Button>
                    <Button variant="ghost" onClick={() => setPreview(null)}>
                      Cancel
                    </Button>
                  </>
                )}
              </div>
            )}
            <p className="sr-only" aria-live="polite">
              {preview ? "New avatar shown. Save to keep it." : ""}
            </p>
          </div>
          {u.github && (
            <Toggle
              label="Show my GitHub details on my profile"
              hint={`Name, bio, location, site and a link to github.com/${u.github.login}. Copied from GitHub each time you sign in with it.`}
              on={s.showGithub !== false}
              onChange={(v) => setting("showGithub", v)}
            />
          )}
          <form
            className="flex items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void save({ handle }, "Handle updated.");
            }}
          >
            <label className="flex-1">
              <span className="mb-1 block text-small font-semibold">Handle</span>
              <input
                value={handle}
                onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20))}
                className="h-10 w-full rounded-md border border-border-strong bg-bg-base px-3 font-mono"
              />
            </label>
            <Button type="submit" variant="secondary" disabled={handle === u.handle || handle.length < 3}>
              Save
            </Button>
          </form>
        </Section>

        <Section title="Play">
          <Toggle label="Reduce motion" hint="Cuts instead of camera moves; no pulsing lights." on={!!s.reducedMotion} onChange={(v) => setting("reducedMotion", v)} />
          <Toggle label="Sound" hint="Three short sounds: patch approved, test pass, incident." on={!!s.sound} onChange={(v) => setting("sound", v)} />
          <label className="flex items-center justify-between gap-4">
            <span>
              <span className="block font-semibold">Echo text speed</span>
              <span className="text-small text-text-secondary">How fast Echo types.</span>
            </span>
            <select
              value={s.echoSpeed ?? 1}
              onChange={(e) => setting("echoSpeed", Number(e.target.value))}
              className="h-10 rounded-md border border-border-strong bg-bg-base px-3"
            >
              {[0.5, 1, 2, 3].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </label>
        </Section>

        <Section title="Accessibility">
          <Toggle
            label="Screen reader optimizations"
            hint="Switches the code editor to its screen-reader mode. Takes effect the next time the editor opens."
            on={!!s.screenReader}
            onChange={(v) => setting("screenReader", v)}
          />
          <Toggle label="Turn off timers" hint="Hides countdowns in the Daily Diff, the Gauntlet and drills. Nothing is scored on speed for you." on={!!s.timersOff} onChange={(v) => setting("timersOff", v)} />
        </Section>

        <Section title="Email">
          <p className="text-small text-text-secondary">
            Incident and on-call emails are off until you turn them on. Every email has a one-click way back here. We write to <span className="font-mono text-text-primary">{u.email}</span>.
          </p>
          <Toggle label="Email me when an incident fires in my city" hint="At most one email per incident." on={!!s.incidentEmail} onChange={(v) => setting("incidentEmail", v)} />
          <Toggle
            label="Weekly on-call digest"
            hint="Once a week: a 2-minute trace built from patches you approved. Only while you've played in the last 30 days."
            on={!!s.onCallEmail}
            onChange={(v) => setting("onCallEmail", v)}
          />
          <Toggle
            label="Weekly challenge emails"
            hint="One email when a new weekly challenge opens. On unless you turn it off."
            on={s.challengeEmail !== false}
            onChange={(v) => setting("challengeEmail", v)}
          />
        </Section>

        <Section title="Leaderboards">
          <Toggle
            label="Show me on leaderboards"
            hint="Off: your handle and avatar stay off the public boards. You still see your own place."
            on={!s.leaderboardHidden}
            onChange={(v) => setting("leaderboardHidden", !v)}
          />
        </Section>

        <Section title="Your data">
          <Toggle
            label="Remember this browser for analytics"
            hint="Off: we count this visit only, with an id that's gone when you close the tab. On: one random id, kept in this browser. No cookies either way."
            on={consent}
            onChange={(v) => {
              setConsent(v ? "granted" : "denied");
              setConsentState(v);
            }}
          />
          <div className="flex items-center justify-between gap-4">
            <span>
              <span className="block font-semibold">Export my data</span>
              <span className="text-small text-text-secondary">Every row we store about your account, as one JSON file.</span>
            </span>
            <a href="/api/me/export" download onClick={() => track("data_exported")} className={buttonClass("secondary", "md")}>
              Export my data
            </a>
          </div>
        </Section>

        <Section title="Sessions">
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => void signOut()}>
              Sign out
            </Button>
            <Button variant="secondary" onClick={() => void signOut(true)}>
              Sign out everywhere
            </Button>
          </div>
        </Section>

        <Section title="Danger zone">
          <p className="text-small text-text-secondary">Deleting your account removes your attempts, XP, licenses and profile for good.</p>
          <Button variant="danger" onClick={() => setDel(true)}>
            Delete account
          </Button>
        </Section>
      </main>
      <Modal open={del} onClose={() => setDel(false)} label="Delete account">
        <form
          className="w-[440px] space-y-4 rounded-lg border border-status-incident bg-bg-raised p-8"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("/api/me", { method: "DELETE", json: { confirm } });
              await fetchMe(true);
              window.location.href = "/";
            } catch (x) {
              toast(x instanceof ApiError ? x.message : "Couldn't delete the account.", "incident");
            }
          }}
        >
          <h2 className="font-display text-heading font-semibold">Delete your account?</h2>
          <p className="text-small text-text-secondary">
            Type <span className="font-mono text-text-primary">{u.handle ?? "delete"}</span> to confirm. This can&apos;t be undone.
          </p>
          <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoFocus aria-label="Confirmation" className="h-10 w-full rounded-md border border-border-strong bg-bg-base px-3 font-mono" />
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setDel(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={confirm !== (u.handle ?? "delete")}>
              Delete for good
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-lg border border-border-default bg-bg-surface p-6">
      <h2 className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="text-small text-text-secondary">{hint}</span>
      </span>
      <button
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={cx("relative h-6 w-11 rounded-full border transition-colors", on ? "border-brand-amber bg-brand-amber" : "border-border-strong bg-bg-base")}
      >
        <span className={cx("absolute top-0.5 size-4 rounded-full transition-[left]", on ? "left-[22px] bg-text-on-amber" : "left-0.5 bg-text-secondary")} />
      </button>
    </div>
  );
}
