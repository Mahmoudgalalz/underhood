"use client";
import { useEffect, useState } from "react";

/** "2d 4h 10m" style, to the minute (days and hours away) or second (under an hour). */
export function timeLeft(ms: number) {
  if (ms <= 0) return "0m";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h ${m}m`;
  if (h) return `${h}h ${m}m`;
  return `${m}m ${String(s % 60).padStart(2, "0")}s`;
}

/**
 * Time until `to`. Ticks once a second (text only, no motion). Screen readers get the value when
 * they reach it, not every tick.
 */
export function Countdown({ to, prefix, className, endedText = "Ended" }: { to: number; prefix?: string; className?: string; endedText?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = now === null ? null : to - now;
  return (
    <span role="timer" aria-live="off" className={className}>
      {left === null ? " " : left <= 0 ? endedText : `${prefix ?? ""}${timeLeft(left)}`}
    </span>
  );
}
