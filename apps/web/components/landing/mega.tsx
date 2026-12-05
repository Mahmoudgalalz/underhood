"use client";
/** Mega mission preview: a terminal you step through by hand, and the five tasks it unlocks. */
import { useState } from "react";
import { Play, RotateCcw } from "lucide-react";
import { buttonClass } from "../ui/Button";
import { cx } from "../ui/cx";

const TERM = [
  { text: "$ underhood pull mega/01-the-ledger", color: "text-text-primary" },
  { text: "cloning the ledger service into ./mega-01", color: "text-text-secondary" },
  { text: "reading BRIEF.md · 5 tasks", color: "text-text-secondary" },
  { text: "echo: online for tasks 1–4. offline for task 5.", color: "text-echo-violet" },
  { text: "ready. your clock starts on your first commit.", color: "text-status-success" },
];

const TASKS = [
  { title: "Map it", body: "Draw the service boundaries and data flow in ARCHITECTURE.md before you touch code.", tag: "see it" },
  { title: "Fix it", body: "The nightly reconcile posts some entries twice. Find out why and prove it with a failing test.", tag: "own it" },
  { title: "Harden it", body: "Make the webhook consumer idempotent, rate-limited, with retries and a dead-letter queue.", tag: "own it" },
  { title: "Review it", body: "Echo opens three pull requests. Approve, reject or ask why. One of them is wrong.", tag: "direct it" },
  { title: "Defend it", body: "Echo goes offline. Walk us through your design decisions in an ADR and a short ownership check.", tag: "own it" },
];
const tagColor = (t: string) => (t === "direct it" ? "text-echo-violet" : t === "see it" ? "text-data-cyan" : "text-brand-amber");

export function MegaPreview() {
  const [step, setStep] = useState(0);
  const full = step >= TERM.length;
  const lines = step === 0 ? [{ text: '# preview the mega mission. press "Pull the repo".', color: "text-text-subtle" }] : TERM.slice(0, step);
  return (
    <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-4">
      <div className="overflow-hidden rounded-2xl border border-border-default bg-bg-base">
        <div className="flex items-center justify-between gap-3 border-b border-border-default bg-bg-surface px-4 py-2.5 font-mono text-[11px] tracking-[0.08em] uppercase">
          <span className="text-text-subtle">terminal · ~/underhood</span>
          <span className="text-data-cyan">{step === 0 ? "idle" : full ? "ready" : "pulling"}</span>
        </div>
        <div aria-live="polite" className="flex min-h-[176px] flex-col gap-1 p-4 font-mono text-small leading-5">
          {lines.map((t) => (
            <div key={t.text} className={cx("break-words whitespace-pre-wrap", t.color)}>
              {t.text}
            </div>
          ))}
          <div className="text-brand-amber" aria-hidden>
            <span>$ </span>
            <span className="inline-block h-4 w-2 bg-brand-amber align-[-3px] motion-safe:animate-[uh-dot_1.1s_steps(1)_infinite]" />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setStep(full ? 0 : step + 1)} className={buttonClass("primary", "md")}>
          {full ? <RotateCcw size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          {step === 0 ? "Pull the repo" : full ? "Reset the preview" : "Next step"}
        </button>
        <span className="text-small text-text-subtle">A preview. Nothing is cloned; the real pull opens with mega mission 01.</span>
      </div>
      <ol className="flex flex-col gap-2" aria-label="The five tasks">
        {TASKS.map((t, i) => (
          <li
            key={t.title}
            className={cx("grid grid-cols-[40px_1fr_auto] items-center gap-4 rounded-[10px] border border-border-default px-4 py-3.5 max-sm:gap-3", full ? "bg-bg-surface" : "bg-bg-base")}
          >
            <span
              className={cx(
                "flex size-8 items-center justify-center rounded-full border font-mono text-small",
                full ? "border-brand-amber text-brand-amber" : "border-border-strong text-text-subtle",
              )}
            >
              {i + 1}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className={cx("text-[15px] leading-6 font-semibold", full ? "text-text-primary" : "text-text-secondary")}>{t.title}</span>
              <span className="text-small text-text-secondary">{t.body}</span>
            </span>
            <span className={cx("font-mono text-[11px] tracking-[0.08em] uppercase max-sm:hidden", tagColor(t.tag))}>{t.tag}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
