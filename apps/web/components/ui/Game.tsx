import { Check } from "lucide-react";
import { cx } from "./cx";

const rankColor: Record<string, string> = {
  intern: "text-rank-intern border-rank-intern",
  builder: "text-rank-builder border-rank-builder",
  reviewer: "text-rank-reviewer border-rank-reviewer",
  architect: "text-rank-architect border-rank-architect",
  steward: "text-rank-steward border-rank-steward",
};
/** 24 px, mono uppercase, 1 px outline. The rank name is always written out. */
export function RankChip({ rank }: { rank: string }) {
  return (
    <span className={cx("inline-flex h-6 items-center rounded-sm border px-2 font-mono text-[11px] leading-4 tracking-[0.08em] uppercase", rankColor[rank] ?? rankColor.intern)}>
      {rank}
    </span>
  );
}

/** 6 px bar, amber fill; gains animate over 600 ms. */
export function XPBar({ value, max, width = 120 }: { value: number; max: number; width?: number }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div className="h-1.5 rounded-[3px] bg-border-default" style={{ width }} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label="XP to next rank">
      <div className="h-full rounded-[3px] bg-brand-amber transition-[width] duration-[600ms] ease-[var(--ease-ui)]" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** 10 violet cells that drain right to left; under 30 it turns warning and says so. */
export function EnergyGauge({ energy, offline = false }: { energy: number; offline?: boolean }) {
  const cells = Math.ceil(energy / 10);
  const low = energy < 30;
  return (
    <div className="flex items-center gap-2" aria-label={offline ? "Echo offline" : `Echo energy ${energy} of 100${low ? ", low energy" : ""}`} role="meter" aria-valuenow={energy} aria-valuemin={0} aria-valuemax={100}>
      <span className="font-mono text-[11px] tracking-[0.08em] text-text-secondary uppercase">echo</span>
      <div className="flex gap-0.5">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={cx(
              "h-3 w-2 rounded-[2px] transition-opacity duration-[var(--uh-duration-panel)]",
              offline ? "bg-text-muted opacity-40" : low ? "bg-status-warning" : "bg-echo-violet",
              i >= cells && "opacity-15",
            )}
          />
        ))}
      </div>
      {offline ? <span className="text-small text-text-subtle">Offline</span> : low ? <span className="text-small text-status-warning">Low energy</span> : null}
    </div>
  );
}

export const PHASES = [
  { id: "brief", label: "Brief" },
  { id: "generate", label: "Generate" },
  { id: "review", label: "Review" },
  { id: "deploy", label: "Deploy" },
  { id: "own", label: "Own it" },
] as const;
export type PhaseId = (typeof PHASES)[number]["id"];

/** Done = check, current = amber ring, upcoming = muted, skipped (manual missions) = dashed. */
export function PhaseStepper({ current, skipped = [] }: { current: PhaseId | "done"; skipped?: PhaseId[] }) {
  const idx = current === "done" ? PHASES.length : PHASES.findIndex((p) => p.id === current);
  return (
    <ol className="flex items-center gap-2" aria-label="Mission phases">
      {PHASES.map((p, i) => {
        const done = i < idx;
        const now = i === idx;
        const skip = skipped.includes(p.id);
        return (
          <li key={p.id} className="flex items-center gap-2" aria-current={now ? "step" : undefined}>
            {i > 0 && <span className={cx("h-px w-6", done || now ? "bg-brand-amber" : "bg-border-default")} aria-hidden />}
            <span
              className={cx(
                "flex size-5 items-center justify-center rounded-full border text-[10px]",
                skip ? "border-dashed border-text-muted text-text-muted" : done ? "border-status-success bg-status-success text-text-on-amber" : now ? "border-2 border-brand-amber" : "border-border-strong",
              )}
              aria-hidden
            >
              {done && !skip ? <Check size={12} strokeWidth={2.5} /> : null}
            </span>
            <span className={cx("text-small", now ? "text-text-primary" : skip ? "text-text-muted line-through" : done ? "text-text-secondary" : "text-text-subtle")}>
              {p.label}
              <span className="sr-only">{done ? (skip ? " (skipped)" : " (done)") : now ? " (current)" : ""}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
