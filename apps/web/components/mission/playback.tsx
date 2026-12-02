"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, StepForward, Tag, Turtle } from "lucide-react";
import { buildTimeline, FRAME_MS, summarize, type Frame, type TraceEvent } from "@underhood/sim";
import { cx } from "../ui/cx";

/** Plays back the real sandbox trace: replay, 0.25x slow-mo and step-through, without re-running code. */
export function usePlayback(events: TraceEvent[]) {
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

  const frame = i >= 0 ? (frames[i] ?? null) : null;
  return {
    frames,
    i,
    frame,
    playing,
    slow,
    labels,
    stepMs: FRAME_MS * (slow ? 4 : 1),
    summary: events.length ? summarize(frames) : "",
    toggle: () => (i >= frames.length - 1 ? (setI(0), setPlaying(true)) : setPlaying((p) => !p)),
    replay: () => (setI(0), setPlaying(true)),
    step: () => (setPlaying(false), setI((x) => Math.min(frames.length - 1, x + 1))),
    toggleSlow: () => setSlow((s) => !s),
    toggleLabels: () => setLabels((l) => !l),
  };
}
export type Playback = ReturnType<typeof usePlayback>;

export function PlaybackBar({ pb, title, extra }: { pb: Playback; title: string; extra?: React.ReactNode }) {
  const none = !pb.frames.length;
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border-default px-4 py-2">
      <span className="font-mono text-small text-text-secondary">{title}</span>
      <div className="flex items-center gap-1" role="toolbar" aria-label="Simulation controls">
        {extra}
        <Ctl label={pb.playing ? "Pause" : "Play"} onClick={pb.toggle} disabled={none}>
          {pb.playing ? <Pause size={16} /> : <Play size={16} />}
        </Ctl>
        <Ctl label="Replay" onClick={pb.replay} disabled={none}>
          <RotateCcw size={16} />
        </Ctl>
        <Ctl label="Step" onClick={pb.step} disabled={none}>
          <StepForward size={16} />
        </Ctl>
        <Ctl label="Slow motion 0.25x" pressed={pb.slow} onClick={pb.toggleSlow}>
          <Turtle size={16} />
        </Ctl>
        <Ctl label="Toggle labels" pressed={pb.labels} onClick={pb.toggleLabels}>
          <Tag size={16} />
        </Ctl>
      </div>
    </div>
  );
}

/** Live text description of the simulation (the 3D view's text equivalent). */
export function Narration({ pb }: { pb: Playback }) {
  const f = pb.frame;
  return (
    <div className="border-t border-border-default px-4 py-2 font-mono text-small">
      <div className="flex items-center justify-between text-text-secondary">
        <span>{pb.frames.length ? `step ${pb.i + 1} / ${pb.frames.length}` : "deploy to run the simulation"}</span>
        {f?.errors.length ? <span className="text-status-incident">{f.errors.length} error(s)</span> : null}
      </div>
      <p className="mt-1 min-h-[22px] text-text-primary" aria-live="polite">
        {f ? f.description : pb.summary}
      </p>
    </div>
  );
}

export function Ctl({ label, children, onClick, disabled, pressed }: { label: string; children: React.ReactNode; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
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

export type { Frame };
