"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Minus, X } from "lucide-react";
import { CATEGORY_LABEL } from "@underhood/game";
import type { FlawCategory } from "@underhood/content/schema";
import type { PublicChallenge } from "@/lib/challenges-server";
import { FLAW_CATEGORIES, formatMs, type ReviewAnswer } from "@/lib/challenges";
import { api, ApiError } from "@/lib/client/api";
import { track } from "@/lib/client/analytics";
import { useMe } from "@/lib/client/me";
import { AppShell } from "@/components/challenges/AppShell";
import { kindLine } from "@/components/challenges/ChallengeBrief";
import { CodeLines } from "@/components/review/CodeLines";
import { Button, buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";

type Run = { limitMs: number; items: { file: string; code: string }[]; startedAt: number; now: number; attempt: number; maxAttempts: number; resumed: boolean };
type ItemResult = { points: number; verdictRight: boolean; lineRight: boolean; categoryRight: boolean };
type Finish = {
  score: number;
  max: number;
  ms: number;
  over: boolean;
  better: boolean;
  xpGain: number;
  results: ItemResult[];
  attemptsLeft: number;
  best: { score: number; timeMs: number | null } | null;
  me: { rank: number } | null;
};

/**
 * A review challenge run, in the Gauntlet's shape: one snippet at a time, approve or reject with
 * a line flagged and (for points) the flaw named. The server holds the answers and the clock.
 */
export function PlayClient({ challenge: c }: { challenge: PublicChallenge }) {
  const { me } = useMe();
  const [run, setRun] = useState<Run | null>(null);
  const [answers, setAnswers] = useState<ReviewAnswer[]>([]);
  const [line, setLine] = useState<number | null>(null);
  const [category, setCategory] = useState<FlawCategory | null>(null);
  const [deadline, setDeadline] = useState(0);
  const [finish, setFinish] = useState<Finish | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sent = useRef(false);
  const timersOff = !!me?.user?.settings?.timersOff;

  async function start() {
    setBusy(true);
    setErr("");
    try {
      const r = await api<Run>(`/api/challenges/${c.slug}/start`, { method: "POST" });
      sent.current = false;
      setRun(r);
      setAnswers([]);
      setLine(null);
      setCategory(null);
      setFinish(null);
      // Server clock: time already used on a resumed run counts.
      setDeadline(Date.now() + r.limitMs - (r.now - r.startedAt));
      track("challenge_started", { challenge: c.slug, kind: c.kind, attempt: r.attempt, resumed: r.resumed });
      requestAnimationFrame(() => headingRef.current?.focus());
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't start a run. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const submit = useCallback(
    async (all: ReviewAnswer[]) => {
      if (!run || sent.current) return;
      sent.current = true;
      setBusy(true);
      try {
        const f = await api<Finish>(`/api/challenges/${c.slug}/submit`, { json: { answers: all } });
        setFinish(f);
        track("challenge_submitted", { challenge: c.slug, kind: c.kind, score: f.score, max: f.max, ms: f.ms, over: f.over });
        requestAnimationFrame(() => headingRef.current?.focus());
      } catch (e) {
        sent.current = false;
        setErr(e instanceof ApiError ? e.message : "Couldn't score the run. Try again.");
      } finally {
        setBusy(false);
      }
    },
    [run, c.slug, c.kind],
  );

  function decide(a: ReviewAnswer) {
    if (!run) return;
    const next = [...answers, a];
    setAnswers(next);
    setLine(null);
    setCategory(null);
    if (next.length >= run.items.length) void submit(next);
    else requestAnimationFrame(() => headingRef.current?.focus());
  }

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!run || finish) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [run, finish]);
  // Time's up: what's answered is scored; the rest count as unanswered.
  useEffect(() => {
    if (run && !finish && deadline && now >= deadline) void submit(answers);
  }, [now, deadline, run, finish, answers, submit]);

  if (me && !me.user)
    return (
      <AppShell>
        <h1 className="font-display text-display-sm font-semibold">{c.title}</h1>
        <p className="mt-2 text-text-secondary">Sign in to play, so your score is checked and kept.</p>
        <Link href={`/signin?next=/challenges/${c.slug}/play`} className={buttonClass("primary", "md", "mt-5")}>
          Sign in
        </Link>
      </AppShell>
    );

  // ---- results
  if (run && finish)
    return (
      <AppShell>
        <h1 ref={headingRef} tabIndex={-1} className="font-display text-display-sm font-semibold focus:outline-none">
          {finish.score} of {finish.max} points in {formatMs(finish.ms)}
        </h1>
        <p className="mt-2 text-text-secondary">
          {finish.over
            ? "Over the time limit, so this run doesn't count."
            : finish.better
              ? `Your best so far${finish.me ? `: #${finish.me.rank} right now` : ""}.`
              : `Your best run stands (${finish.best?.score ?? 0} points).`}
          {finish.xpGain ? ` +${finish.xpGain} XP for taking part.` : ""}
        </p>
        <p className="mt-1 text-small text-text-subtle">The answers are shown on the challenge page when it closes, so nobody can pass them on.</p>
        <ol className="mt-6 max-w-[720px] space-y-2" aria-label="Your answers">
          {finish.results.map((r, i) => (
            <li key={i} className="flex items-center gap-3 rounded-lg border border-border-default p-3 text-small">
              {r.points === 2 ? (
                <Check size={16} className="text-status-success" aria-hidden />
              ) : r.points === 1 ? (
                <Minus size={16} className="text-status-warning" aria-hidden />
              ) : (
                <X size={16} className="text-status-incident" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate">
                {i + 1}. {run.items[i]!.file}
              </span>
              <span className="text-text-secondary">{describe(r, answers[i] ?? null)}</span>
              <span className="w-16 text-right font-mono tabular-nums">{r.points}/2</span>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={`/challenges/${c.slug}`} className={buttonClass("primary", "md")}>
            See the standings
          </Link>
          {finish.attemptsLeft > 0 && (
            <Button variant="secondary" onClick={start} disabled={busy}>
              Run it again ({finish.attemptsLeft} left)
            </Button>
          )}
        </div>
        {err && (
          <p role="alert" className="mt-3 text-small text-status-incident">
            {err}
          </p>
        )}
      </AppShell>
    );

  // ---- a run in progress
  if (run) {
    const i = Math.min(answers.length, run.items.length - 1);
    const item = run.items[i]!;
    const left = deadline - now;
    return (
      <AppShell>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 ref={headingRef} tabIndex={-1} className="font-display text-heading font-semibold focus:outline-none">
            Snippet {i + 1} of {run.items.length}
          </h1>
          {timersOff ? (
            <p className="text-small text-text-subtle">Timer hidden</p>
          ) : (
            <p className={cx("font-mono text-heading tabular-nums", left < 30_000 ? "text-status-incident" : "text-text-primary")} role="timer" aria-label={`${formatMs(left)} left`}>
              {formatMs(left)}
            </p>
          )}
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-bg-raised" aria-hidden>
          <div className="h-full bg-brand-amber motion-safe:transition-[width]" style={{ width: `${(answers.length / run.items.length) * 100}%` }} />
        </div>
        <p className="mt-4 text-small text-text-secondary">
          Approve it if it&apos;s clean. If it isn&apos;t, select the flawed line, name the flaw, and reject. A clean approve is 2 points; a reject is 1 for the line and 1 for the flaw.
        </p>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_280px] items-start gap-6 max-lg:grid-cols-1">
          <CodeLines key={i} file={item.file} code={item.code} selected={line} onSelect={(n) => setLine((s) => (s === n ? null : n))} disabled={busy} />
          <fieldset className="rounded-lg border border-border-default bg-bg-surface p-3" disabled={busy}>
            <legend className="px-1 text-small font-semibold">Name the flaw (when rejecting)</legend>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {FLAW_CATEGORIES.map((k) => (
                <label
                  key={k}
                  className={cx(
                    "cursor-pointer rounded-full border px-2.5 py-1 text-[12px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-amber",
                    category === k ? "border-brand-amber bg-brand-amber/16 text-text-primary" : "border-border-strong text-text-secondary hover:bg-bg-raised",
                  )}
                >
                  <input type="radio" name="category" value={k} checked={category === k} onChange={() => setCategory(k)} className="sr-only" />
                  {CATEGORY_LABEL[k]}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => decide({ verdict: "approve" })} disabled={busy}>
            Approve
          </Button>
          <Button variant="danger" onClick={() => line !== null && decide({ verdict: "reject", line, category })} disabled={busy || line === null}>
            {line === null ? "Reject (select a line)" : `Reject line ${line}${category ? `: ${CATEGORY_LABEL[category]}` : ""}`}
          </Button>
        </div>
        {err && (
          <p role="alert" className="mt-3 text-small text-status-incident">
            {err}{" "}
            <button className="underline" onClick={() => submit(answers)}>
              Retry
            </button>
          </p>
        )}
      </AppShell>
    );
  }

  // ---- start screen
  return (
    <AppShell>
      <p className="font-mono text-small text-brand-amber">Weekly challenge · review set</p>
      <h1 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-display-sm font-semibold focus:outline-none">
        {c.title}
      </h1>
      <p className="mt-2 text-text-secondary">{kindLine(c)}</p>
      <ul className="mt-4 max-w-[60ch] list-disc space-y-1 pl-5 text-small text-text-secondary">
        <li>Everyone gets the same snippets. Some are clean, some hide one flaw.</li>
        <li>The clock starts when you press Start and runs on the server, even if you close the tab.</li>
        <li>Your best run counts. Ties go to the faster run.</li>
      </ul>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button size="lg" onClick={start} disabled={busy || !me}>
          Start
        </Button>
        <Link href={`/challenges/${c.slug}`} className={buttonClass("ghost", "lg")}>
          Back to the challenge
        </Link>
      </div>
      {err && (
        <p role="alert" className="mt-3 text-small text-status-incident">
          {err}
        </p>
      )}
    </AppShell>
  );
}

function describe(r: ItemResult, a: ReviewAnswer) {
  if (!a) return "no answer";
  if (a.verdict === "approve") return r.verdictRight ? "approved, right" : "approved, but it wasn't clean";
  if (!r.verdictRight) return "rejected, but it was clean";
  return `rejected: line ${r.lineRight ? "right" : "wrong"}, flaw ${r.categoryRight ? "right" : a.category ? "wrong" : "not named"}`;
}
