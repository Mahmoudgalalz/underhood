"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { districts, licenses } from "@underhood/content";
import { useMe } from "@/lib/client/me";
import { GUEST_INTRO_KEY, loadGuest } from "@/lib/client/guest";
import { missionHref, nodeState, ordered } from "@/lib/client/progress";
import { TopBar } from "@/components/shell/TopBar";
import { GuestReminder, IncidentBanner } from "@/components/city/Banners";
import { LearningCheckCard } from "@/components/city/LearningCheck";
import { NodeMark, nodeLabel, type NodeState } from "@/components/game/MissionNode";
import { LicenseBadge } from "@/components/game/LicenseBadge";
import { SignInCard } from "@/components/auth/SignInCard";
import { Modal } from "@/components/ui/Modal";
import { cx } from "@/components/ui/cx";
import { buttonClass } from "@/components/ui/Button";
import { ExamCard } from "@/components/exam/ExamCard";

const loop = districts.find((d) => d.id === "loop")!;
const missionsHere = ordered.filter((m) => m.district === "loop");

/** Each mission is a building: broken (dark), repaired (lit), incident (red, pulsing). */
export function LoopClient() {
  const { me } = useMe();
  const [guestDone, setGuestDone] = useState(false);
  const [save, setSave] = useState(false);
  useEffect(() => {
    if (me && !me.user) void loadGuest<{ phase: string }>(GUEST_INTRO_KEY).then((s) => setGuestDone(s?.phase === "done"));
  }, [me]);
  const owned = new Map(me?.licenses?.map((l) => [l.id, l.state]) ?? []);

  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <IncidentBanner me={me} />
      <GuestReminder me={me} onSave={() => setSave(true)} />
      <main className="mx-auto max-w-[1200px] px-6 py-10">
        <Link href="/city" className="mb-4 inline-flex items-center gap-1 text-small text-text-secondary hover:text-text-primary">
          <ArrowLeft size={14} /> The city
        </Link>
        <div className="mb-8 flex items-end justify-between gap-8">
          <div>
            <h1 className="font-display text-display-sm font-semibold">{loop.name}</h1>
            <p className="text-text-secondary">{loop.subject}</p>
            <Link href="/drills" className={cx(buttonClass("secondary", "sm"), "mt-3")}>
              Order drills
            </Link>
          </div>
          <ul className="flex gap-4" aria-label="Licenses in this district">
            {licenses.map((l) => (
              <li key={l.id} className="flex items-center gap-2">
                <LicenseBadge state={owned.get(l.id) ?? "locked"} label={l.name} size={32} />
                <span className="max-w-[110px] text-small leading-tight text-text-secondary">{l.name}</span>
              </li>
            ))}
          </ul>
        </div>

        <LearningCheckCard me={me} className="mb-6 max-w-[560px]" />
        <ol className="grid grid-cols-3 gap-4">
          {missionsHere.map((m, i) => {
            const state: NodeState = me ? nodeState(me, m.id, guestDone) : "locked";
            const open = state !== "locked";
            const guestBlocked = me && !me.user && i > 0;
            const p = me?.progress?.[m.id];
            const body = (
              <>
                <Building state={state} />
                <div className="flex items-start gap-3 p-4">
                  <NodeMark state={state} />
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">
                      mission {m.sortOrder} · {m.type}
                      {m.license ? " · license" : ""}
                    </p>
                    <p className="truncate font-semibold">{m.title}</p>
                    <p className="text-small text-text-secondary">
                      {nodeLabel(state)}
                      {p?.total != null && (state === "passed" || state === "mastered") ? ` · ${p.total}/100` : ""}
                      {p?.postmortem ? " · Postmortem" : ""}
                    </p>
                  </div>
                </div>
              </>
            );
            const cls = cx(
              "block overflow-hidden rounded-lg border bg-bg-surface text-left transition-colors",
              state === "incident" ? "border-status-incident" : state === "available" || state === "in_progress" ? "border-brand-amber/60 hover:border-brand-amber" : "border-border-default",
              open && "hover:bg-bg-raised",
            );
            return (
              <li key={m.id}>
                {!open ? (
                  <div className={cx(cls, "opacity-60")} aria-disabled>
                    {body}
                  </div>
                ) : guestBlocked ? (
                  <button className={cx(cls, "w-full")} onClick={() => setSave(true)}>
                    {body}
                  </button>
                ) : (
                  <Link href={state === "incident" ? `/incident/${me!.incidents!.find((x) => x.missionId === m.id)!.id}` : missionHref(m.id, !!me?.user)} className={cls}>
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
        <div className="mt-8 max-w-[520px]">
          <ExamCard me={me} />
        </div>
      </main>
      <Modal open={save} onClose={() => setSave(false)} label="Save your shift">
        <SignInCard title="Save your shift" body="Mission 1 needs an account so your progress and licenses stick." onLater={() => setSave(false)} callbackURL="/city/loop" />
      </Modal>
    </div>
  );
}

/** A small flat building: dark when broken, lit when repaired, red when there's an incident. */
function Building({ state }: { state: NodeState }) {
  const lit = state === "passed" || state === "mastered";
  const red = state === "incident";
  const windows = Array.from({ length: 12 }, (_, i) => i);
  return (
    <div className={cx("relative flex h-28 items-end justify-center border-b border-border-default", red ? "bg-status-incident/8" : lit ? "bg-brand-amber/8" : "bg-bg-base")} aria-hidden>
      <div className={cx("grid h-20 w-24 grid-cols-4 gap-1.5 rounded-t-sm border border-b-0 p-2", red ? "border-status-incident" : lit ? "border-border-strong bg-bg-raised" : "border-border-default bg-bg-surface")}>
        {windows.map((i) => (
          <span
            key={i}
            className={cx(
              "rounded-[1px]",
              red ? "bg-status-incident motion-safe:animate-[uh-dot_1.2s_ease-in-out_infinite]" : lit ? (i % 3 ? "bg-brand-amber" : "bg-data-cyan") : state === "available" || state === "in_progress" ? (i === 5 ? "bg-brand-amber" : "bg-border-default") : "bg-border-default",
            )}
          />
        ))}
      </div>
    </div>
  );
}
