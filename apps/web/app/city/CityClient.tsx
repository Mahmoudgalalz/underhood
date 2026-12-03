"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { districts, missions } from "@underhood/content";
import { useMe } from "@/lib/client/me";
import { TopBar } from "@/components/shell/TopBar";
import { CityMap } from "@/components/city/CityMap";
import { GuestReminder, IncidentBanner } from "@/components/city/Banners";
import { DistrictWaitlist, nextDistrict } from "@/components/city/DistrictWaitlist";
import { LearningCheckCard } from "@/components/city/LearningCheck";
import { SignInCard } from "@/components/auth/SignInCard";
import { Modal } from "@/components/ui/Modal";
import { buttonClass } from "@/components/ui/Button";
import { nextMission } from "@/lib/client/progress";

export function CityClient() {
  const { me } = useMe();
  const [save, setSave] = useState(false);
  const [coach, setCoach] = useState(false);
  useEffect(() => {
    if (me?.user && !localStorage.getItem("underhood.coach.city")) setCoach(true);
  }, [me]);
  const dismissCoach = () => (localStorage.setItem("underhood.coach.city", "1"), setCoach(false));
  const next = me?.user ? nextMission(me) : null;
  const loop = districts.find((d) => d.id === "loop")!;
  const done = me?.progress ? Object.values(me.progress).filter((p) => p.status === "passed" || p.status === "mastered").length : 0;

  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <IncidentBanner me={me} />
      <GuestReminder me={me} onSave={() => setSave(true)} />
      <main className="mx-auto grid max-w-[1200px] grid-cols-[1fr_360px] gap-10 px-6 py-10">
        <section aria-label="City map">
          <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">the city</p>
          <h1 className="mb-6 font-display text-display-sm font-semibold">Six districts. One is awake.</h1>
          <CityMap />
        </section>
        <aside className="space-y-4 pt-16">
          <div className="rounded-lg border border-border-default bg-bg-raised p-6">
            <p className="font-mono text-[11px] tracking-[0.08em] text-brand-amber uppercase">open now</p>
            <h2 className="mt-1 font-display text-heading font-semibold">{loop.name}</h2>
            <p className="mt-1 text-small text-text-secondary">{loop.subject}</p>
            <p className="mt-3 text-small text-text-subtle">
              {done} of {missions.length} missions repaired
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {next ? (
                <Link href={next.href} className={buttonClass("primary", "md")}>
                  {next.label}
                </Link>
              ) : !me?.user ? (
                <Link href="/play/intro" className={buttonClass("primary", "md")}>
                  Play the first mission
                </Link>
              ) : null}
              <Link href="/city/loop" className={buttonClass("secondary", "md")}>
                Enter the district
              </Link>
              <Link href="/drills" className={buttonClass("ghost", "md")}>
                Order drills
              </Link>
            </div>
          </div>
          <nav aria-label="Daily and timed modes" className="flex flex-wrap gap-2 rounded-lg border border-border-default bg-bg-surface p-4">
            <Link href="/daily" className={buttonClass("secondary", "sm")}>Daily Diff</Link>
            <Link href="/gauntlet" className={buttonClass("secondary", "sm")}>Review Gauntlet</Link>
          </nav>
          <LearningCheckCard me={me} />
          {nextDistrict && (
            <div className="rounded-lg border border-border-default bg-bg-surface p-6">
              <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">next district opens</p>
              <h2 className="mt-1 font-display text-heading font-semibold">{nextDistrict.name}</h2>
              <p className="mt-1 mb-4 text-small text-text-secondary">{nextDistrict.subject}</p>
              {me && <DistrictWaitlist districtId={nextDistrict.id} signedInEmail={me.user?.email} location="city" />}
            </div>
          )}
          {coach && (
            <div role="note" className="rounded-lg border border-echo-violet bg-bg-surface p-4 motion-safe:animate-[uh-in_300ms_var(--ease-ui)]">
              <p className="text-small">
                <span className="font-semibold">Mission 1 is a Manual mission.</span> Echo is locked, and that&apos;s the point.
              </p>
              <button onClick={dismissCoach} className="mt-2 text-small text-text-secondary underline hover:text-text-primary">
                Got it
              </button>
            </div>
          )}
        </aside>
      </main>
      <Modal open={save} onClose={() => setSave(false)} label="Save your shift">
        <SignInCard title="Save your shift" body="Your score, XP and your first step toward a license stay with you." onLater={() => setSave(false)} />
      </Modal>
    </div>
  );
}
