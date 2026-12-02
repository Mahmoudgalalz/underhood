"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, StepForward, Tag, Turtle } from "lucide-react";
import { buildTimeline, FRAME_MS, summarize, type Frame, type TraceEvent } from "@underhood/sim";
import { cx } from "../ui/cx";

/**
 * The simulation as a flat diagram: lanes for the call stack, microtasks and macrotasks. This is
 * the 2D fallback (no WebGL, low fps, reduced motion) and the M2 viewport. It plays back the
 * real trace from the sandbox: replay, 0.25x slow-mo and step-through without re-running code.
 */
export function Lanes({ events, title, onFrame }: { events: TraceEvent[]; title: string; onFrame?: (f: Frame | null) => void }) {
  const frames = useMemo(() => buildTimeline(events), [events]);
  const [i, setI] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [labels, setLabels] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setI(frames.length ? 0 : -1);
    setPlaying(frames.length > 0);
  }, [frames]);
  useEffect(() => {
    if (!playing) return;
    if (i >= frames.length - 1) {
      setPlaying(false);
      return;
    }
    timer.current = setTimeout(() => setI((x) => x + 1), FRAME_MS * (slow ? 4 : 1));
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [playing, i, frames.length, slow]);
  const f = i >= 0 ? frames[i] : undefined;
  useEffect(() => onFrame?.(f ?? null), [f, onFrame]);

  return (
    <div className="relative flex h-full flex-col bg-bg-base" aria-label={`${title}: runtime simulation`}>
      <div className="flex items-center justify-between gap-2 border-b border-border-default px-4 py-2">
        <span className="font-mono text-small text-text-secondary">the loop · factory floor</span>
        <div className="flex items-center gap-1" role="toolbar" aria-label="Simulation controls">
          <Ctl label={playing ? "Pause" : "Play"} onClick={() => (i >= frames.length - 1 ? (setI(0), setPlaying(true)) : setPlaying((p) => !p))} disabled={!frames.length}>
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </Ctl>
          <Ctl label="Replay" onClick={() => (setI(0), setPlaying(true))} disabled={!frames.length}>
            <RotateCcw size={16} />
          </Ctl>
          <Ctl label="Step" onClick={() => (setPlaying(false), setI((x) => Math.min(frames.length - 1, x + 1)))} disabled={!frames.length}>
            <StepForward size={16} />
          </Ctl>
          <Ctl label="Slow motion 0.25x" pressed={slow} onClick={() => setSlow((s) => !s)}>
            <Turtle size={16} />
          </Ctl>
          <Ctl label="Toggle labels" pressed={labels} onClick={() => setLabels((l) => !l)}>
            <Tag size={16} />
          </Ctl>
        </div>
      </div>

      <div className="grid flex-1 grid-rows-[auto_1fr_1fr] gap-4 overflow-hidden p-6">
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

      <div className="border-t border-border-default px-4 py-2 font-mono text-small">
        <div className="flex items-center justify-between text-text-secondary">
          <span>{frames.length ? `step ${i + 1} / ${frames.length}` : "deploy to run the simulation"}</span>
          {f?.errors.length ? <span className="text-status-incident">{f.errors.length} error(s)</span> : null}
        </div>
        {/* Live text description of the simulation for screen readers. */}
        <p className="mt-1 min-h-[22px] text-text-primary" aria-live="polite">
          {f ? f.description : events.length ? summarize(frames) : ""}
        </p>
      </div>
    </div>
  );
}

function Ctl({ label, children, onClick, disabled, pressed }: { label: string; children: React.ReactNode; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cx("flex size-8 items-center justify-center rounded-sm text-text-secondary hover:bg-bg-raised hover:text-text-primary disabled:opacity-30", pressed && "bg-bg-raised text-brand-amber")}
    >
      {children}
    </button>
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
