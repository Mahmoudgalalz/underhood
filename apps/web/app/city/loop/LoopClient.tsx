"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ListOrdered } from "lucide-react";
import { districts, licenses } from "@underhood/content";
import { useMe, type Me } from "@/lib/client/me";
import { GUEST_INTRO_KEY, loadGuest } from "@/lib/client/guest";
import { nextMission, nodeState, ordered } from "@/lib/client/progress";
import { TopBar } from "@/components/shell/TopBar";
import { GuestReminder, IncidentBanner } from "@/components/city/Banners";
import { LearningCheckCard } from "@/components/city/LearningCheck";
import { DistrictMap, type DistrictMapHandle } from "@/components/city/DistrictMap";
import { MissionPanel } from "@/components/city/MissionPanel";
import { MISSION_TYPES, type MissionType } from "@/components/game/missionTypes";
import type { NodeState } from "@/components/game/MissionNode";
import { LicenseBadge } from "@/components/game/LicenseBadge";
import { SignInCard } from "@/components/auth/SignInCard";
import { Modal } from "@/components/ui/Modal";
import { buttonClass } from "@/components/ui/Button";
import { ExamCard } from "@/components/exam/ExamCard";

const loop = districts.find((d) => d.id === "loop")!;
const missionsHere = ordered.filter((m) => m.district === "loop");
const cleared = (s: NodeState) => s === "passed" || s === "mastered";

/** The district view: each mission a building on one street, lit as far as the player has come. */
export function LoopClient() {
  const { me } = useMe();
  const [guestDone, setGuestDone] = useState(false);
  const [save, setSave] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const map = useRef<DistrictMapHandle>(null);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (me && !me.user) void loadGuest<{ phase: string }>(GUEST_INTRO_KEY).then((s) => setGuestDone(s?.phase === "done"));
  }, [me]);

  const states: NodeState[] = missionsHere.map((m) => (me ? nodeState(me, m.id, guestDone) : "locked"));
  const scores = missionsHere.map((m) => me?.progress?.[m.id]?.total ?? null);
  const owned = new Map(me?.licenses?.map((l) => [l.id, l.state]) ?? []);
  // Restored = passed at least once, even if something shipped there has since fired an incident.
  const done = missionsHere.filter((m) => ["passed", "mastered"].includes(me?.progress?.[m.id]?.status ?? "")).length;
  const sel = missionsHere.findIndex((m) => m.id === selected);

  const select = (id: string) => {
    if (id === selected) return close();
    setSelected(id);
    requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
  };
  function close() {
    const was = selected;
    setSelected(null);
    if (was) requestAnimationFrame(() => map.current?.focus(was));
  }
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <IncidentBanner me={me} />
      <GuestReminder me={me} onSave={() => setSave(true)} />
      <main className="mx-auto max-w-[1280px] px-6 pt-8 pb-16">
        <Link href="/city" className="mb-3 inline-flex items-center gap-1 text-small text-text-secondary hover:text-text-primary">
          <ArrowLeft size={14} /> The city
        </Link>
        <header className="flex items-end justify-between gap-8">
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">district 1 · open</p>
            <h1 className="font-display text-display-sm font-semibold">{loop.name}</h1>
            <p className="text-text-secondary">{loop.subject}</p>
          </div>
          <div className="w-[280px]" aria-label="District progress">
            <p className="flex items-baseline justify-between text-small">
              <span className="text-text-secondary">Buildings restored</span>
              <span className="font-mono">
                {done}/{missionsHere.length}
              </span>
            </p>
            <div className="mt-2 h-1.5 rounded-[3px] bg-border-default" role="progressbar" aria-valuemin={0} aria-valuemax={missionsHere.length} aria-valuenow={done} aria-label="Missions passed">
              <div className="h-full rounded-[3px] bg-brand-amber transition-[width] duration-[600ms]" style={{ width: `${(done / missionsHere.length) * 100}%` }} />
            </div>
          </div>
        </header>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_360px] items-start gap-8">
          <section aria-label="District map" className="-mx-2">
            <DistrictMap
              ref={map}
              missions={missionsHere}
              states={states}
              scores={scores}
              selected={selected}
              onSelect={select}
              label={`${loop.name}: ${missionsHere.length} missions in play order. Select one for details.`}
            />
            <p className="mt-1 text-center text-small text-text-subtle">Select a building to see its mission. Tab moves along the street; Esc closes the panel.</p>
          </section>

          <aside className="sticky top-6 space-y-4" aria-label={sel >= 0 ? "Selected mission" : "District overview"}>
            {sel >= 0 ? (
              <MissionPanel ref={panel} mission={missionsHere[sel]!} state={states[sel]!} me={me} onSave={() => setSave(true)} onClose={close} />
            ) : (
              <Overview me={me} states={states} onShow={select} />
            )}
          </aside>
        </div>

        <div className="mt-10 grid grid-cols-3 gap-4">
          <section className="rounded-lg border border-border-default bg-bg-surface p-5" aria-labelledby="licenses-title">
            <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">delegation</p>
            <h2 id="licenses-title" className="font-display text-heading font-semibold">
              Licenses
            </h2>
            <p className="mt-1 mb-3 text-small text-text-secondary">Master a Manual mission to earn its license. After that, Echo answers that skill&apos;s questions for you.</p>
            <ul className="space-y-2">
              {licenses
                .filter((l) => l.district === "loop")
                .map((l) => {
                  const proof = missionsHere.find((m) => m.id === l.proofMission);
                  return (
                    <li key={l.id} className="flex items-center gap-3">
                      <LicenseBadge state={owned.get(l.id) ?? "locked"} label={l.name} size={28} />
                      <div className="min-w-0 text-small leading-tight">
                        <p className="font-semibold">{l.name}</p>
                        {proof && (
                          <button type="button" onClick={() => select(proof.id)} className="text-text-subtle underline-offset-2 hover:text-text-primary hover:underline">
                            Proof: mission {proof.sortOrder}, {proof.title}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
            </ul>
          </section>
          <section className="flex flex-col rounded-lg border border-border-default bg-bg-surface p-5" aria-labelledby="drills-title">
            <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">practice</p>
            <h2 id="drills-title" className="font-display text-heading font-semibold">
              Order drills
            </h2>
            <p className="mt-1 mb-4 flex-1 text-small text-text-secondary">Predict the order an event-loop snippet prints in. Endless, no score to lose, and the sandbox is the answer key.</p>
            <Link href="/drills" className={buttonClass("secondary", "sm", "self-start")}>
              <ListOrdered size={14} aria-hidden /> Open the drills
            </Link>
          </section>
          <ExamCard me={me} />
        </div>
      </main>
      <Modal open={save} onClose={() => setSave(false)} label="Save your shift">
        <SignInCard title="Save your shift" body="Mission 1 needs an account so your progress and licenses stick." onLater={() => setSave(false)} callbackURL="/city/loop" />
      </Modal>
    </div>
  );
}

/** The right column when no building is selected: what's next, any tip, and how to read the map. */
function Overview({ me, states, onShow }: { me: Me | null; states: NodeState[]; onShow: (id: string) => void }) {
  const next = me?.user ? nextMission(me) : null;
  const nextIdx = states.findIndex((s) => s === "incident") >= 0 ? states.findIndex((s) => s === "incident") : states.findIndex((s) => s === "available" || s === "in_progress");
  const nm = missionsHere[nextIdx];
  const href = next?.href ?? (me && !me.user && nextIdx === 0 ? "/play/intro" : null);
  // The title is right above, so the button says only what it does.
  const label = href ? (states[nextIdx] === "incident" ? "Trace the incident" : states[nextIdx] === "in_progress" ? "Continue" : "Start mission") : null;
  return (
    <>
      <section className="rounded-lg border border-border-default bg-bg-raised p-6" aria-labelledby="next-title">
        <p className="font-mono text-[11px] tracking-[0.08em] text-brand-amber uppercase">{nm ? (states[nextIdx] === "incident" ? "incident" : "next up") : "district"}</p>
        {nm ? (
          <>
            <h2 id="next-title" className="mt-1 font-display text-heading font-semibold">
              {nm.title}
            </h2>
            <p className="mt-1 text-small text-text-secondary">
              Mission {nm.sortOrder} · {MISSION_TYPES[nm.type].label}
            </p>
            <p className="mt-3 line-clamp-3 text-small">{nm.objective}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {href && label ? (
                <Link href={href} className={buttonClass(states[nextIdx] === "incident" ? "danger" : "primary", "md")}>
                  {label}
                </Link>
              ) : (
                <button type="button" className={buttonClass("primary", "md")} onClick={() => onShow(nm.id)}>
                  Details
                </button>
              )}
              <button type="button" className={buttonClass("ghost", "md")} onClick={() => onShow(nm.id)}>
                Show on map <ArrowRight size={14} aria-hidden />
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="next-title" className="mt-1 font-display text-heading font-semibold">
              {states.every(cleared) ? "Every building is lit" : "Loading the district"}
            </h2>
            <p className="mt-1 text-small text-text-secondary">{states.every(cleared) ? "Retry any mission to chase Mastered, or sit the certification exam." : "One moment."}</p>
          </>
        )}
      </section>
      <LearningCheckCard me={me} />
      <section className="rounded-lg border border-border-default bg-bg-surface p-5" aria-labelledby="legend-title">
        <h2 id="legend-title" className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">reading the map</h2>
        <ul className="mt-3 space-y-3">
          {(Object.keys(MISSION_TYPES) as MissionType[]).map((k) => {
            const t = MISSION_TYPES[k];
            const Icon = t.icon;
            return (
              <li key={k} className="flex gap-3 text-small">
                <Icon size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-text-secondary" aria-hidden />
                <p>
                  <span className="font-semibold">{t.building}</span> <span className="text-text-subtle">· {t.label}</span>
                  <span className="block text-text-secondary">{t.blurb}</span>
                </p>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 border-t border-border-default pt-3 text-small text-text-secondary">
          Dark in fog: locked. A lit door: open. Lit windows: passed. A star: mastered. Red: an incident to trace.
        </p>
      </section>
    </>
  );
}
