"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, ListOrdered, Timer, Trophy, X } from "lucide-react";
import { districts } from "@underhood/content";
import { useMe, type Me } from "@/lib/client/me";
import { TopBar } from "@/components/shell/TopBar";
import { CityMap, DISTRICT_TAG } from "@/components/city/CityMap";
import { GuestReminder, IncidentBanner } from "@/components/city/Banners";
import { DistrictWaitlist } from "@/components/city/DistrictWaitlist";
import { LearningCheckCard } from "@/components/city/LearningCheck";
import { SignInCard } from "@/components/auth/SignInCard";
import { WeeklyChallengeCard } from "@/components/challenges/WeeklyChallengeCard";
import { MISSION_TYPES } from "@/components/game/missionTypes";
import { Modal } from "@/components/ui/Modal";
import { buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { nextMission, nodeState, ordered } from "@/lib/client/progress";

const isCleared = (me: Me | null, id: string) => ["passed", "mastered"].includes(me?.progress?.[id]?.status ?? "");
const openDistricts = districts.filter((d) => d.isOpen).sort((a, b) => a.sortOrder - b.sortOrder);
type DistrictId = (typeof districts)[number]["id"];

/** Where the player stands in one district: missions cleared and the next building to enter. */
function districtStatus(me: Me | null, id: string) {
  const list = ordered.filter((m) => m.district === id);
  const done = list.filter((m) => isCleared(me, m.id)).length;
  const nextM = me?.user ? list.find((m) => ["available", "in_progress", "incident"].includes(nodeState(me, m.id))) : list[0];
  const idx = openDistricts.findIndex((d) => d.id === id);
  const before = openDistricts.slice(0, idx).flatMap((d) => ordered.filter((m) => m.district === d.id));
  // Reached: every district before it is done, or the player already has progress here.
  const reached = idx <= 0 || before.every((m) => isCleared(me, m.id)) || list.some((m) => !!me?.progress?.[m.id]);
  return { id, done, total: list.length, nextM, reached, inProgress: !!(me?.user && nextM && nodeState(me, nextM.id) === "in_progress") };
}

/** The district the player is working in: where their next mission is, else the last open one. */
function currentStatus(me: Me | null) {
  const all = openDistricts.map((d) => districtStatus(me, d.id));
  const cur = all.find((x) => x.reached && x.done < x.total) ?? all[all.length - 1]!;
  return { ...cur, incident: me?.incidents?.[0], all };
}

function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <div className="h-1.5 rounded-[3px] bg-border-default" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <div className="h-full rounded-[3px] bg-brand-amber" style={{ width: `${(value / max) * 100}%` }} />
    </div>
  );
}

export function CityClient() {
  const { me } = useMe();
  const [save, setSave] = useState(false);
  const [coach, setCoach] = useState(false);
  useEffect(() => {
    if (me?.user && !localStorage.getItem("underhood.coach.city")) setCoach(true);
  }, [me]);
  const dismissCoach = () => (localStorage.setItem("underhood.coach.city", "1"), setCoach(false));
  const s = currentStatus(me);
  const statusOf = (id: string) => s.all.find((x) => x.id === id);
  const incidentDistricts = [...new Set((me?.incidents ?? []).map((i) => ordered.find((m) => m.id === i.missionId)?.district).filter(Boolean))] as DistrictId[];

  /** The district card under the map: what the hovered (or pinned) district is, and where it stands. */
  const card = (id: DistrictId, close: (() => void) | null) => {
    const d = districts.find((x) => x.id === id)!;
    const ds = statusOf(id);
    const prev = openDistricts[openDistricts.findIndex((x) => x.id === id) - 1];
    return (
      <div
        key={id}
        className={cx(
          "relative grid min-h-[132px] grid-cols-[minmax(0,1fr)_300px] gap-8 rounded-lg border bg-bg-raised p-5 motion-safe:animate-[uh-in_120ms_var(--ease-ui)]",
          d.isOpen ? "border-brand-amber/60" : "border-border-strong",
        )}
      >
        {close && (
          <button type="button" onClick={close} aria-label="Close (Escape)" title="Close (Esc)" className="absolute top-3 right-3 rounded-md p-1 text-text-subtle hover:bg-bg-surface hover:text-text-primary">
            <X size={16} />
          </button>
        )}
        <div>
          <p className={cx("font-mono text-[11px] tracking-[0.08em] uppercase", d.isOpen ? "text-brand-amber" : "text-text-subtle")}>
            {DISTRICT_TAG[id]} · {d.isOpen ? "open now" : "coming soon"}
          </p>
          <h2 className="mt-1 font-display text-heading font-semibold">{d.name}</h2>
          <p className="mt-1 text-small">
            {!d.isOpen && <span className="text-text-secondary">Will teach: </span>}
            {d.subject}
          </p>
          {!d.isOpen && <p className="mt-2 text-small text-text-subtle">Districts open one at a time, in city order.</p>}
        </div>
        {d.isOpen && ds ? (
          <div className="pr-2">
            <p className="flex justify-between text-small">
              <span className="text-text-secondary">Missions passed</span>
              <span className="font-mono">
                {ds.done}/{ds.total}
              </span>
            </p>
            <div className="mt-1.5">
              <Meter value={ds.done} max={ds.total} label={`Missions passed in ${d.name}`} />
            </div>
            {incidentDistricts.includes(id) ? (
              <p className="mt-3 truncate text-small text-status-incident">An incident is waiting to be traced.</p>
            ) : !ds.reached && prev ? (
              <p className="mt-3 truncate text-small text-text-secondary">Opens after {prev.name}.</p>
            ) : ds.total > 0 && ds.done === ds.total ? (
              <p className="mt-3 truncate text-small text-text-secondary">Every building is lit.</p>
            ) : (
              ds.nextM && (
                <p className="mt-3 truncate text-small">
                  <span className="text-text-secondary">{ds.inProgress ? "In progress: " : "Next: "}</span>
                  mission {ds.nextM.sortOrder}, {ds.nextM.title}
                </p>
              )
            )}
            <Link href={`/city/${id}`} className={buttonClass(ds.reached ? "secondary" : "ghost", "sm", "mt-3")}>
              {ds.reached ? "Enter the district" : "Look around"}
            </Link>
          </div>
        ) : (
          <div className="pt-6 pr-6">{me ? <DistrictWaitlist key={d.id} districtId={d.id} signedInEmail={me.user?.email} location="city" /> : null}</div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <IncidentBanner me={me} />
      <GuestReminder me={me} onSave={() => setSave(true)} />
      <main className="mx-auto grid max-w-[1280px] grid-cols-[minmax(0,1fr)_360px] items-start gap-10 px-6 pt-8 pb-16">
        <section aria-label="City map">
          <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">the city</p>
          <h1 className="font-display text-display-sm font-semibold">
            {districts.length} districts. {openDistricts.length} {openDistricts.length === 1 ? "is" : "are"} awake.
          </h1>
          <p className="text-text-secondary">
            One street, in order: {openDistricts.map((d) => d.name).join(", then ")}. Each district lights up as you restore it.
          </p>
          <div className="mt-2">
            <CityMap
              card={card}
              label="Districts"
              incidents={incidentDistricts}
              progress={Object.fromEntries(s.all.map((x) => [x.id, { done: x.done, total: x.total, reached: x.reached }]))}
            />
          </div>
        </section>

        <aside className="sticky top-6 space-y-4 pt-6" aria-label="Your shift">
          <ContinueCard me={me} s={s} />
          <nav aria-label="Short modes" className="grid grid-cols-3 gap-2">
            {[
              { href: "/daily", icon: CalendarDays, label: "Daily Diff", note: "One patch a day" },
              { href: "/gauntlet", icon: Timer, label: "Gauntlet", note: "Timed reviews" },
              { href: "/drills", icon: ListOrdered, label: "Order drills", note: "Event-loop order" },
            ].map(({ href, icon: Icon, label, note }) => (
              <Link key={href} href={href} className="group rounded-lg border border-border-default bg-bg-surface p-3 transition-colors duration-[var(--uh-duration-fast)] hover:border-border-strong hover:bg-bg-raised">
                <Icon size={18} strokeWidth={1.5} className="text-text-secondary group-hover:text-brand-amber" aria-hidden />
                <span className="mt-2 block text-small font-semibold">{label}</span>
                <span className="block text-[12px] leading-4 text-text-subtle">{note}</span>
              </Link>
            ))}
          </nav>
          <WeeklyChallengeCard />
          <Link href="/leaderboard" className="group flex items-center gap-3 rounded-lg border border-border-default bg-bg-surface px-3 py-2.5 transition-colors duration-[var(--uh-duration-fast)] hover:border-border-strong hover:bg-bg-raised">
            <Trophy size={18} strokeWidth={1.5} className="text-text-secondary group-hover:text-brand-amber" aria-hidden />
            <span className="text-small font-semibold">Leaderboard</span>
            <span className="ml-auto text-[12px] text-text-subtle">This week and all time</span>
          </Link>
          {/* One tip at a time: the first-visit coach note, then the learning check. */}
          {coach ? (
            <div role="note" className="relative rounded-lg border border-echo-violet/70 bg-bg-surface p-4 motion-safe:animate-[uh-in_300ms_var(--ease-ui)]">
              <p className="font-mono text-[11px] tracking-[0.08em] text-echo-violet uppercase">tip</p>
              <p className="mt-1 text-small">
                <span className="font-semibold">Manual missions lock Echo.</span> You write the code yourself, and that&apos;s the point.
              </p>
              <button onClick={dismissCoach} className="mt-2 text-small text-text-secondary underline hover:text-text-primary">
                Got it
              </button>
            </div>
          ) : (
            <LearningCheckCard me={me} />
          )}
        </aside>
      </main>
      <Modal open={save} onClose={() => setSave(false)} label="Save your shift">
        <SignInCard title="Save your shift" body="Your score, XP and your first step toward a license stay with you." onLater={() => setSave(false)} />
      </Modal>
    </div>
  );
}

/** The one primary card: continue where you left off. */
function ContinueCard({ me, s }: { me: Me | null; s: ReturnType<typeof currentStatus> }) {
  const name = districts.find((d) => d.id === s.id)?.name ?? "The district";
  const allDone = s.all.every((x) => x.total > 0 && x.done === x.total);
  const next = me?.user ? nextMission(me) : null;
  const guest = !!me && !me.user;
  const m = s.nextM;
  const eyebrow = s.incident ? "incident" : guest ? "start here" : allDone ? "district restored" : s.inProgress ? "continue" : s.done ? "next up" : "your first shift";
  return (
    <section aria-labelledby="continue-title" className={cx("rounded-lg border bg-bg-raised p-6", s.incident ? "border-status-incident" : "border-brand-amber/50")}>
      <p className={cx("font-mono text-[11px] tracking-[0.08em] uppercase", s.incident ? "text-status-incident" : "text-brand-amber")}>{eyebrow}</p>
      {!me ? (
        <div className="mt-2 space-y-2" aria-hidden>
          <div className="h-6 w-2/3 rounded-sm bg-bg-surface" />
          <div className="h-4 w-full rounded-sm bg-bg-surface" />
        </div>
      ) : s.incident ? (
        <>
          <h2 id="continue-title" className="mt-1 font-display text-heading font-semibold">
            Something you shipped failed
          </h2>
          <p className="mt-1 text-small text-text-secondary">Trace it before your next mission. A correct trace wins back half the review points.</p>
        </>
      ) : allDone ? (
        <>
          <h2 id="continue-title" className="mt-1 font-display text-heading font-semibold">
            Every open district is restored
          </h2>
          <p className="mt-1 text-small text-text-secondary">Chase Mastered on a retry, sit a certification exam, or take this week&apos;s challenge.</p>
        </>
      ) : m ? (
        <>
          <h2 id="continue-title" className="mt-1 font-display text-heading font-semibold">
            {m.title}
          </h2>
          <p className="mt-0.5 text-small text-text-secondary">
            {name} · mission {m.sortOrder} · {MISSION_TYPES[m.type].label}
          </p>
          <p className="mt-3 line-clamp-2 text-small">{m.objective}</p>
        </>
      ) : null}
      {me && (
        <>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex-1">
              <Meter value={s.done} max={s.total} label={`Missions passed in ${name}`} />
            </div>
            <span className="font-mono text-small text-text-secondary">
              {s.done}/{s.total}
            </span>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {next ? (
              <Link href={next.href} className={buttonClass(s.incident ? "danger" : "primary", "md")}>
                {s.incident ? "Trace it" : s.inProgress ? "Continue" : "Start"}
              </Link>
            ) : guest ? (
              <Link href="/play/intro" className={buttonClass("primary", "md")}>
                Play the first mission
              </Link>
            ) : allDone ? (
              <Link href={`/exam/${s.id}`} className={buttonClass("primary", "md")}>
                Certification exam
              </Link>
            ) : null}
            <Link href={`/city/${s.id}`} className={buttonClass("secondary", "md")}>
              Enter {name}
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
