import { cx } from "./cx";

export type EchoState = "idle" | "thinking" | "confident" | "offline";

/** Echo's core: an icosahedron drawn flat. States by motion and color, never a face. */
export function EchoCore({ state = "idle", size = 28 }: { state?: EchoState; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-50 -50 100 100"
      aria-hidden
      className={cx(
        "shrink-0 transition-[opacity,transform,filter] duration-[var(--uh-duration-modal)]",
        state === "idle" && "motion-safe:animate-[uh-spin_12s_linear_infinite]",
        state === "thinking" && "motion-safe:animate-[uh-spin_3s_linear_infinite,uh-pulse_0.8s_ease-in-out_infinite]",
        state === "confident" && "drop-shadow-[0_0_6px_var(--uh-color-echo-violet)]",
        state === "offline" && "translate-y-1 opacity-40 grayscale",
      )}
    >
      <g className={state === "offline" ? "stroke-text-muted" : "stroke-echo-violet"} fill="none" strokeWidth="3" strokeLinejoin="round">
        <polygon points="0,-44 38,-22 38,22 0,44 -38,22 -38,-22" />
        <polyline points="-38,-22 0,-6 38,-22" />
        <polyline points="0,-44 0,-6 -22,26 22,26 0,-6" />
        <polyline points="-38,22 -22,26 0,44 22,26 38,22" />
      </g>
    </svg>
  );
}

/** Echo speaks in lowercase monospace inside a violet-bordered panel. */
export function EchoSays({ children, state = "confident", className }: { children: React.ReactNode; state?: EchoState; className?: string }) {
  return (
    <div className={cx("flex gap-3 rounded-lg border border-echo-violet bg-bg-surface p-4", className)}>
      <EchoCore state={state} />
      <p className="font-mono text-code text-text-primary">{children}</p>
    </div>
  );
}
