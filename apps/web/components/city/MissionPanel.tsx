"use client";
import { forwardRef } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { licenses, type PublicMission } from "@underhood/content";
import type { Me } from "@/lib/client/me";
import { missionHref, ordered } from "@/lib/client/progress";
import { MISSION_TYPES } from "../game/missionTypes";
import { NodeMark, nodeLabel, type NodeState } from "../game/MissionNode";
import { LicenseBadge } from "../game/LicenseBadge";
import { buttonClass } from "../ui/Button";
import { cx } from "../ui/cx";

const ACTION: Partial<Record<NodeState, string>> = { available: "Start", in_progress: "Continue", passed: "Retry", mastered: "Retry", incident: "Trace incident" };

/** Why a locked mission is locked, in the player's terms. */
function unlockHint(m: PublicMission, me: Me | null) {
  const i = ordered.findIndex((x) => x.id === m.id);
  const prev = ordered[i - 1];
  if (me && !me.user) return i === 1 ? "Finish the first mission, then save your shift to open this one." : "Save your shift to keep going past the first mission. Each one opens when the one before it passes.";
  return prev ? `Pass mission ${prev.sortOrder}, ${prev.title}, to open this one.` : "Opens when the district opens.";
}

type Props = {
  mission: PublicMission;
  state: NodeState;
  me: Me | null;
  /** Guests past the intro: the action asks them to save their shift. */
  onSave: () => void;
  onClose: () => void;
};

/** The selected building: what the mission is, where the player stands on it, and the one thing to do next. */
export const MissionPanel = forwardRef<HTMLElement, Props>(function MissionPanel({ mission: m, state, me, onSave, onClose }, ref) {
  const t = MISSION_TYPES[m.type];
  const Icon = t.icon;
  const p = me?.progress?.[m.id];
  const owned = new Map(me?.licenses?.map((l) => [l.id, l.state]) ?? []);
  const related = licenses.filter((l) => l.id === m.license || (m.skills as readonly string[]).includes(l.id));
  const i = ordered.findIndex((x) => x.id === m.id);
  const guestBlocked = !!me && !me.user && i > 0;
  const incident = me?.incidents?.find((x) => x.missionId === m.id);
  const action = ACTION[state];
  const href = state === "incident" && incident ? `/incident/${incident.id}` : missionHref(m.id, !!me?.user);
  const variant = state === "incident" ? "danger" : state === "passed" || state === "mastered" ? "secondary" : "primary";

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="mission-panel-title"
      className={cx(
        "relative rounded-lg border bg-bg-raised p-6 outline-none motion-safe:animate-[uh-in_200ms_var(--ease-ui)]",
        state === "incident" ? "border-status-incident" : state === "locked" ? "border-border-default" : "border-brand-amber/50",
      )}
    >
      <button type="button" onClick={onClose} aria-label="Close (Escape)" title="Close (Esc)" className="absolute top-4 right-4 rounded-md p-1 text-text-subtle hover:bg-bg-surface hover:text-text-primary">
        <X size={18} />
      </button>
      <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">mission {m.sortOrder}</p>
      <h2 id="mission-panel-title" className="mt-1 pr-8 font-display text-heading font-semibold">
        {m.title}
      </h2>

      <div className="mt-3 flex items-center gap-3">
        <NodeMark state={state} size={28} />
        <p className="text-small">
          <span className="font-semibold">{nodeLabel(state)}</span>
          {p?.total != null && (state === "passed" || state === "mastered") && <span className="text-text-secondary"> · best {p.total}/100</span>}
          {p?.postmortem && <span className="text-text-secondary"> · postmortem</span>}
        </p>
      </div>

      <div className="mt-5 flex gap-3 rounded-md border border-border-default bg-bg-surface p-3">
        <Icon size={20} strokeWidth={1.5} className="mt-0.5 shrink-0 text-brand-amber" aria-hidden />
        <div>
          <p className="text-small font-semibold">
            {t.label} mission <span className="font-normal text-text-subtle">· {t.building.toLowerCase()}</span>
          </p>
          <p className="text-small text-text-secondary">{t.blurb}</p>
        </div>
      </div>

      <h3 className="mt-5 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">objective</h3>
      <p className="mt-1 text-small">{m.objective}</p>

      {related.length > 0 && (
        <>
          <h3 className="mt-5 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">licenses</h3>
          <ul className="mt-2 space-y-2">
            {related.map((l) => (
              <li key={l.id} className="flex items-center gap-3 text-small leading-tight">
                <LicenseBadge state={owned.get(l.id) ?? "locked"} label={l.name} size={26} />
                <span>
                  <span className="block">{l.name}</span>
                  <span className="block text-text-subtle">
                    {l.id === m.license ? "Earned by mastering this mission" : owned.get(l.id) ? "Held: Echo can answer its questions here" : "Practised here"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-6 border-t border-border-default pt-5">
        {state === "locked" ? (
          <p className="flex gap-2 text-small text-text-secondary">{unlockHint(m, me)}</p>
        ) : guestBlocked ? (
          <>
            <p className="mb-3 text-small text-text-secondary">This mission needs an account so your progress and licenses stick.</p>
            <button type="button" onClick={onSave} className={buttonClass("primary", "md", "w-full")}>
              Save your shift to start
            </button>
          </>
        ) : action ? (
          <Link href={href} className={buttonClass(variant, "md", "w-full")}>
            {action}
            {state === "available" || state === "in_progress" ? `: ${m.title}` : ""}
          </Link>
        ) : null}
      </div>
    </section>
  );
});
