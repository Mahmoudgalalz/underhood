"use client";
import type { Frame } from "@underhood/sim";
import { cx } from "../ui/cx";

/**
 * The simulation as a flat diagram: lanes for the call stack, microtasks and macrotasks. This is
 * the 2D view (no WebGL, low fps, reduced motion, or by choice). Playback lives in usePlayback.
 */
export function LanesBoard({ frame: f, labels }: { frame: Frame | null; labels: boolean }) {
  return (
    <div className="grid h-full grid-rows-[auto_1fr_1fr] gap-4 overflow-hidden p-6">
      <Lane name="Call stack" hint="the worker arm: one thing at a time" tone="amber">
        {f?.running ? <Chip label={f.running.label} labels={labels} tone="amber" running /> : <span className="text-small text-text-subtle">idle</span>}
      </Lane>
      <Lane name="Microtasks" hint="promise reactions, queueMicrotask: drained first" tone="cyan">
        {f?.micro.map((x) => <Chip key={x.id} label={x.label} labels={labels} tone="cyan" />)}
      </Lane>
      <Lane name="Macrotasks" hint="timers: one per turn of the loop" tone="cyan">
        {f?.macro.map((x) => <Chip key={x.id} label={x.label} labels={labels} tone="cyan" />)}
      </Lane>
    </div>
  );
}

function Lane({ name, hint, tone, children }: { name: string; hint: string; tone: "amber" | "cyan"; children: React.ReactNode }) {
  return (
    <section className="flex min-h-[72px] flex-col rounded-lg border border-border-default bg-bg-surface p-3">
      <header className="mb-2 flex items-baseline gap-2">
        <h3 className={cx("font-mono text-[11px] tracking-[0.08em] uppercase", tone === "amber" ? "text-brand-amber" : "text-data-cyan")}>{name}</h3>
        <span className="text-small text-text-subtle">{hint}</span>
      </header>
      <div className="flex flex-wrap items-start gap-2">{children}</div>
    </section>
  );
}
function Chip({ label, labels, tone, running }: { label: string; labels: boolean; tone: "amber" | "cyan"; running?: boolean }) {
  return (
    <span
      className={cx(
        "inline-flex h-7 items-center gap-1.5 rounded-sm border px-2 font-mono text-[12px] motion-safe:animate-[uh-in_200ms_var(--ease-ui)]",
        tone === "amber" ? "border-brand-amber text-brand-amber" : "border-data-cyan text-data-cyan",
        running && "bg-brand-amber/16",
      )}
    >
      <span className={cx("size-2 rotate-45", tone === "amber" ? "bg-brand-amber" : "bg-data-cyan")} aria-hidden />
      {labels ? label : null}
    </span>
  );
}
