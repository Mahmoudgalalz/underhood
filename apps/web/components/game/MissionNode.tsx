import { Check, Lock, Star } from "lucide-react";
import { cx } from "../ui/cx";

export type NodeState = "locked" | "available" | "in_progress" | "passed" | "mastered" | "incident";
const label: Record<NodeState, string> = {
  locked: "Locked",
  available: "Available",
  in_progress: "In progress",
  passed: "Passed",
  mastered: "Mastered",
  incident: "Incident",
};

/** A mission's state: always an icon plus a text label, never color alone. */
export function NodeMark({ state, size = 32 }: { state: NodeState; size?: number }) {
  const s = { width: size, height: size };
  return (
    <span
      style={s}
      className={cx(
        "relative flex shrink-0 items-center justify-center rounded-full border-2",
        state === "locked" && "border-text-muted text-text-muted",
        state === "available" && "border-brand-amber text-brand-amber motion-safe:animate-[uh-light-pulse_2s_ease-in-out_infinite]",
        state === "in_progress" && "border-brand-amber text-brand-amber",
        state === "passed" && "border-status-success text-status-success",
        state === "mastered" && "border-brand-amber bg-brand-amber text-text-on-amber",
        state === "incident" && "border-status-incident text-status-incident",
      )}
      aria-hidden
    >
      {state === "locked" && <Lock size={size * 0.45} />}
      {state === "in_progress" && <span className="absolute inset-[3px] rounded-full bg-[conic-gradient(var(--color-brand-amber)_50%,transparent_0)] opacity-40" />}
      {state === "passed" && <Check size={size * 0.5} strokeWidth={2.5} />}
      {state === "mastered" && <Star size={size * 0.45} fill="currentColor" />}
      {state === "incident" && <span className="size-2.5 rounded-full bg-status-incident motion-safe:animate-[uh-dot_1.2s_ease-in-out_infinite]" />}
    </span>
  );
}
export const nodeLabel = (s: NodeState) => label[s];
