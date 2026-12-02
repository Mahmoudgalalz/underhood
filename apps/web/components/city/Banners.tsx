"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { missions } from "@underhood/content";
import type { Me } from "@/lib/client/me";
import { loadGuest, GUEST_INTRO_KEY } from "@/lib/client/guest";
import { buttonClass } from "../ui/Button";

/** Full-width red bar with a pulsing dot and "Trace it". */
export function IncidentBanner({ me }: { me: Me | null }) {
  const i = me?.incidents?.[0];
  if (!i) return null;
  const m = missions.find((x) => x.id === i.missionId);
  return (
    <div role="alert" className="flex items-center gap-3 bg-status-incident px-6 py-2.5 text-text-on-amber">
      <span className="size-2.5 rounded-full bg-text-on-amber motion-safe:animate-[uh-dot_1.2s_ease-in-out_infinite]" aria-hidden />
      <p className="flex-1 font-semibold">Incident: something you approved{m ? ` near ${m.title}` : ""} just failed in production.</p>
      <Link href={`/incident/${i.id}`} className="rounded-md bg-text-on-amber px-3 py-1.5 text-small font-semibold text-status-incident">
        Trace it
      </Link>
    </div>
  );
}

/** Guests who finished the intro but didn't sign in. */
export function GuestReminder({ me, onSave }: { me: Me | null; onSave: () => void }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (me && !me.user) void loadGuest<{ phase: string }>(GUEST_INTRO_KEY).then((s) => setDone(s?.phase === "done"));
  }, [me]);
  if (!me || me.user) return null;
  return (
    <div className="flex items-center gap-3 border-b border-status-warning/40 bg-bg-surface px-6 py-2 text-small">
      <span className="size-2 rounded-full bg-status-warning" aria-hidden />
      <p className="flex-1 text-text-secondary">{done ? "Progress not saved. Your first shift lives only in this browser." : "You're looking around as a guest."}</p>
      {done ? (
        <button className={buttonClass("primary", "sm")} onClick={onSave}>
          Save it
        </button>
      ) : (
        <Link href="/play/intro" className={buttonClass("primary", "sm")}>
          Play the first mission
        </Link>
      )}
    </div>
  );
}
