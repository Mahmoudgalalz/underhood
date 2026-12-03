"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { PublicQuestion } from "@underhood/game";
import type { FinishResult } from "@/lib/client/driver";
import { buttonClass } from "../ui/Button";
import { cx } from "../ui/cx";

const ROWS = [
  { key: "brief", label: "Brief", max: 20 },
  { key: "review", label: "Review", max: 35 },
  { key: "deploy", label: "Deploy", max: 15 },
  { key: "ownership", label: "Ownership", max: 30 },
] as const;
const catLabel: Record<string, string> = {
  "race-condition": "Race condition",
  "missing-await": "Missing await",
  "unhandled-rejection": "Unhandled rejection",
  "off-by-one": "Off-by-one",
  "wrong-api": "Wrong API",
  other: "Other",
};

function useCountUp(target: number, start: boolean, ms = 400) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!start) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setV(target);
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, start, ms]);
  return v;
}

/** Score breakdown: four rows count up one after another (400 ms each), then the total and stamp. */
export function Result({
  result,
  manual,
  nextHref,
  retry,
  after,
  questions = [],
}: {
  result: FinishResult;
  manual: boolean;
  nextHref?: string | null;
  retry: () => void;
  after?: React.ReactNode;
  questions?: PublicQuestion[];
}) {
  const b = result.breakdown;
  const rows = ROWS.filter((r) => !(manual && (r.key === "brief" || r.key === "review")));
  const [step, setStep] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return setStep(rows.length + 1);
    if (step > rows.length) return;
    const t = setTimeout(() => setStep((s) => s + 1), step === 0 ? 150 : 420);
    return () => clearTimeout(t);
  }, [step, rows.length]);
  const total = useCountUp(b.total, step > rows.length, 600);
  const stamp = b.status === "mastered" ? "Mastered" : b.status === "passed" ? "Passed" : "Incident";
  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-border-default bg-bg-raised p-6">
        <div className="mb-4 flex min-h-[48px] items-center justify-between gap-4">
          <h2 className="font-display text-heading font-semibold">Shift report</h2>
          {step > rows.length && (
            <span
              className={cx(
                "-rotate-[4deg] rounded-md border-2 px-3 py-1 font-display text-display-sm font-semibold motion-safe:animate-[uh-in_320ms_var(--ease-ui)]",
                b.status === "failed" ? "border-status-incident text-status-incident" : "border-brand-amber text-brand-amber",
              )}
            >
              {stamp}
            </span>
          )}
        </div>
        <dl className="space-y-2">
          {rows.map((r, i) => (
            <Row key={r.key} label={r.label} value={(b[r.key] as number | null) ?? 0} max={r.max} start={step > i} />
          ))}
          <div className="flex items-baseline justify-between border-t border-border-default pt-3">
            <dt className="font-display text-heading font-semibold">Total</dt>
            <dd className="font-mono text-display-sm text-text-primary tabular-nums" aria-live="polite">
              {step > rows.length ? total : "–"}
              <span className="text-small text-text-subtle"> / 100</span>
            </dd>
          </div>
        </dl>
        {step > rows.length && (
          <p className="mt-4 font-mono text-small text-brand-amber">
            +{result.breakdown.xpGain ?? b.xp} XP{b.energyLeft ? ` (includes ${Math.round(b.energyLeft * 0.2)} for unused echo energy)` : ""}
          </p>
        )}
      </div>

      {result.licenseEarned && (
        <div className="rounded-lg border border-brand-amber bg-brand-amber/8 p-4">
          <p className="font-display text-heading font-semibold text-brand-amber">License earned</p>
          <p className="text-text-secondary">You proved {result.licenseEarned.replace(/-/g, " ")} by hand. Echo can do this part for you from now on.</p>
        </div>
      )}

      {result.incident && (
        <div role="alert" className="flex items-center gap-3 rounded-lg border border-status-incident bg-status-incident/8 p-4">
          <span className="size-2.5 rounded-full bg-status-incident motion-safe:animate-[uh-dot_1.2s_ease-in-out_infinite]" aria-hidden />
          <p className="flex-1">
            <span className="font-semibold text-status-incident">Incident.</span> Something you approved earlier just failed in production. Trace it before your next shift.
          </p>
          <Link href={`/incident/${result.incident}`} className={buttonClass("danger", "sm")}>
            Trace it
          </Link>
        </div>
      )}

      {result.reveal && (
        <div className="rounded-lg border border-border-default bg-bg-surface p-4">
          <p className="mb-2 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">what echo's patch carried</p>
          {result.reveal.flaws.length ? (
            <ul className="space-y-3">
              {result.reveal.flaws.map((f) => (
                <li key={f.id}>
                  <p className="font-semibold text-status-incident">
                    {catLabel[f.category] ?? f.category}: {f.title}
                  </p>
                  <p className="text-text-secondary">{f.explanation}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-text-secondary">Nothing. This one was clean. Approving it was the right call.</p>
          )}
          {result.reveal.review && (
            <p className="mt-3 text-small text-text-secondary">
              {result.reveal.flaws.length
                ? `Your review: verdict ${result.reveal.review.verdictCorrect ? "right" : "wrong"} · category ${result.reveal.review.categoryCorrect ? "right" : "wrong"} · line ${result.reveal.review.lineCorrect ? "right" : "missed"}.`
                : `Your review: ${result.reveal.review.verdictCorrect ? "approved, correctly" : "rejected a clean patch"}.`}
            </p>
          )}
        </div>
      )}

      <AnswerNotes result={result} questions={questions} />

      <div className="flex flex-wrap gap-3">
        {b.status !== "failed" && nextHref && !result.incident ? (
          <Link href={nextHref} className={buttonClass("primary", "lg")}>
            Next mission
          </Link>
        ) : null}
        <button type="button" onClick={retry} className={buttonClass(b.status === "failed" ? "primary" : "secondary", "lg")}>
          {b.status === "failed" ? "Retry the shift" : "Replay"}
        </button>
        <Link href="/city" className={buttonClass("ghost", "lg")}>
          Back to the city
        </Link>
      </div>
      {after}
    </div>
  );
}

function Row({ label, value, max, start }: { label: string; value: number; max: number; start: boolean }) {
  const v = useCountUp(value, start);
  return (
    <div className="flex items-baseline justify-between">
      <dt className="text-text-secondary">{label}</dt>
      <dd className="font-mono tabular-nums">
        <span className={start ? "text-text-primary" : "text-text-muted"}>{start ? v : 0}</span>
        <span className="text-text-subtle"> / {max}</span>
      </dd>
    </div>
  );
}

/** What the grader read in each written answer: per rubric item, covered or not, with a note. */
function AnswerNotes({ result, questions }: { result: FinishResult; questions: PublicQuestion[] }) {
  const written = result.ownership.filter((o) => o.items?.length);
  if (!written.length) return null;
  return (
    <div className="rounded-lg border border-border-default bg-bg-surface p-4">
      <p className="mb-3 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">how your answers read</p>
      <ul className="space-y-4">
        {written.map((o) => {
          const q = questions.find((x) => x.id === o.id);
          return (
            <li key={o.id}>
              {q && <p className="mb-1 font-semibold">{q.prompt}</p>}
              <ul className="space-y-1 text-small">
                {o.items!.map((i) => (
                  <li key={i.label} className="flex gap-2">
                    <span aria-hidden className={i.covered ? "text-status-success" : "text-text-subtle"}>
                      {i.covered ? "✓" : "○"}
                    </span>
                    <span>
                      <span className="sr-only">{i.covered ? "Covered: " : "Missing: "}</span>
                      <span className={i.covered ? "text-text-primary" : "text-text-secondary"}>{i.label}</span>
                      {i.note ? <span className="text-text-subtle"> · {i.note}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
              {o.feedback && <p className="mt-2 text-small text-text-secondary">{o.feedback}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
