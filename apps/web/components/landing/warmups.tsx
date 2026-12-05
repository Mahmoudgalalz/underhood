"use client";
/**
 * The landing's three warm-ups (spot the bug, incident patrol, brief Echo) and the HUD they feed.
 *
 * Practice only: XP, rank and licenses here live in React state on this page and nowhere else.
 * Nothing is stored, sent to the server, merged into an account or ranked. Analytics gets a
 * completion event without any score.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Building2, CircleCheck, CircleX, Play } from "lucide-react";
import { track } from "@/lib/client/analytics";
import { LicenseBadge } from "../game/LicenseBadge";
import { buttonClass } from "../ui/Button";
import { EchoSays } from "../ui/Echo";
import { RankChip, XPBar } from "../ui/Game";
import { cx } from "../ui/cx";
import { Eyebrow } from "./Eyebrow";

const XP_MAX = 300;
const PATROL_LICENSE = 10;

type Warmups = {
  bug: boolean;
  patrolBest: number;
  brief: boolean;
  setBug: () => void;
  setPatrolBest: (n: number) => void;
  setBrief: () => void;
};
const Ctx = createContext<Warmups | null>(null);
const useWarmups = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useWarmups outside WarmupProvider");
  return c;
};

const done = (name: "spot" | "patrol" | "brief") => track("landing_objective_completed", { objective: name });

export function WarmupProvider({ children }: { children: React.ReactNode }) {
  const [bug, setBugState] = useState(false);
  const [patrolBest, setBest] = useState(0);
  const [brief, setBriefState] = useState(false);
  const setBug = useCallback(() => setBugState(true), []);
  const setBrief = useCallback(() => setBriefState(true), []);
  const setPatrolBest = useCallback((n: number) => setBest((b) => Math.max(b, n)), []);
  return <Ctx.Provider value={{ bug, patrolBest, brief, setBug, setPatrolBest, setBrief }}>{children}</Ctx.Provider>;
}

// ---------------------------------------------------------------- shared bits

const card = "flex min-w-0 flex-col gap-4 rounded-2xl border border-border-default bg-bg-surface p-6 max-sm:p-4";
const mono = "font-mono";

function CardHead({ eyebrow, xp }: { eyebrow: string; xp: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Eyebrow>{eyebrow}</Eyebrow>
      <span className={cx(mono, "text-small text-brand-amber")}>{xp}</span>
    </div>
  );
}

function Verdict({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  const Icon = ok ? CircleCheck : CircleX;
  return (
    <div
      className={cx(
        "flex items-start gap-3 rounded-[10px] border px-4 py-3",
        ok ? "border-status-success bg-status-success/7 text-status-success" : "border-status-incident bg-status-incident/8 text-status-incident",
      )}
    >
      <Icon size={20} aria-hidden className="mt-0.5 shrink-0" />
      <p className="text-[15px] leading-6 text-text-primary">{children}</p>
    </div>
  );
}

// ---------------------------------------------------------------- 1: spot the bug

const CODE = [
  "async function syncInvoices(ids) {",
  "  const totals = [];",
  "  for (const id of ids) {",
  "    const res = fetchInvoice(id);",
  "    totals.push(res.total);",
  "  }",
  "  return totals;",
  "}",
];
const BUG = 3;

export function SpotTheBug() {
  const { bug: right, setBug } = useWarmups();
  const [pick, setPick] = useState<number | null>(null);
  const shown = right ? BUG : pick;
  const choose = (i: number) => {
    if (right) return;
    setPick(i);
    if (i === BUG) {
      setBug();
      done("spot");
    }
  };
  return (
    <section aria-label="Warm-up 1: spot the bug" className={cx(card, "flex-[1_1_480px]")}>
      <CardHead eyebrow="warm-up 1 of 3 · own it" xp="+100 XP" />
      <h2 className="font-display text-[20px] leading-7 font-semibold">Echo says it&apos;s done. Find the line that breaks.</h2>
      <EchoSays>done. synced every invoice in one loop. ship it?</EchoSays>
      <div role="group" aria-label="sync-invoices.js" className="flex flex-col overflow-x-auto rounded-[10px] border border-border-default bg-bg-base py-2">
        <div className={cx(mono, "px-4 pb-2 text-[11px] tracking-[0.08em] text-text-subtle uppercase")}>sync-invoices.js · click a line</div>
        {CODE.map((text, i) => {
          const picked = shown === i;
          const good = picked && i === BUG;
          const bad = picked && i !== BUG;
          return (
            <button
              key={i}
              type="button"
              aria-pressed={picked}
              onClick={() => choose(i)}
              className={cx(
                mono,
                "grid min-h-8 cursor-pointer grid-cols-[36px_1fr_auto] items-center gap-2 px-4 text-left text-[14px] leading-[22px] text-text-primary transition-colors hover:bg-bg-raised max-sm:text-[12px]",
                good && "bg-brand-amber/16 hover:bg-brand-amber/16",
                bad && "bg-status-incident/7",
              )}
            >
              <span className="text-right text-text-subtle">{i + 1}</span>
              <span className="whitespace-pre">{text}</span>
              <span className={cx("text-[11px] tracking-[0.08em] uppercase", good ? "text-brand-amber" : "text-status-incident")}>{good ? "flagged" : bad ? "fine" : ""}</span>
            </button>
          );
        })}
      </div>
      <div role="status" aria-live="polite">
        {shown === BUG ? (
          <Verdict ok>
            <strong className="text-status-success">Good catch.</strong> That <code className={cx(mono, "text-brand-amber")}>await</code> was missing inside the loop, so{" "}
            <code className={mono}>res</code> was a pending promise and every total came back undefined. +100 XP
          </Verdict>
        ) : pick !== null ? (
          <Verdict ok={false}>
            <strong className="text-status-incident">Incident.</strong> Line {pick + 1} runs fine. Trace where <code className={mono}>res</code> comes from and try again.
          </Verdict>
        ) : null}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- 2: incident patrol

const SERVICES = ["auth", "queue", "cache", "billing", "search", "mail", "cron", "api", "ledger", "cdn", "ws", "logs"];
const COLS = 4;
const ROUND_S = 15;
const SPAWN_MS = 1100;

export function IncidentPatrol() {
  const { patrolBest: best, setPatrolBest } = useWarmups();
  const [running, setRunning] = useState(false);
  const [played, setPlayed] = useState(false);
  const [time, setTime] = useState(ROUND_S);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState(0);
  const [lit, setLit] = useState<number[]>([]);
  const [fixed, setFixed] = useState<number[]>([]);
  const timers = useRef<{ spawn?: ReturnType<typeof setInterval>; clock?: ReturnType<typeof setInterval> }>({});
  const scoreRef = useRef(0);
  const litRef = useRef<number[]>([]);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);

  const stop = useCallback(() => {
    clearInterval(timers.current.spawn);
    clearInterval(timers.current.clock);
    timers.current = {};
  }, []);
  useEffect(() => stop, [stop]);

  const spawn = () => {
    const a = Math.floor(Math.random() * SERVICES.length);
    let b = Math.floor(Math.random() * SERVICES.length);
    if (b === a) b = (a + 5) % SERVICES.length;
    const timedOut = litRef.current.length;
    setMissed((m) => m + timedOut);
    litRef.current = scoreRef.current > 6 ? [a, b] : [a];
    setLit(litRef.current);
    setFixed([]);
  };

  const start = () => {
    stop();
    scoreRef.current = 0;
    litRef.current = [];
    setRunning(true);
    setPlayed(true);
    setTime(ROUND_S);
    setScore(0);
    setMissed(0);
    setFixed([]);
    spawn();
    timers.current.spawn = setInterval(spawn, SPAWN_MS);
    let t = ROUND_S;
    timers.current.clock = setInterval(() => {
      t -= 1;
      setTime(Math.max(0, t));
      if (t <= 0) {
        stop();
        setRunning(false);
        litRef.current = [];
        setLit([]);
        const s = scoreRef.current;
        setPatrolBest(s);
        if (s >= PATROL_LICENSE) done("patrol");
      }
    }, 1000);
    // Put focus in the grid so a keyboard player can start moving straight away.
    requestAnimationFrame(() => cells.current[0]?.focus());
  };

  const fix = (i: number) => {
    if (!running || !litRef.current.includes(i)) return;
    litRef.current = litRef.current.filter((x) => x !== i);
    setLit(litRef.current);
    setFixed((f) => [...f, i]);
    scoreRef.current += 1;
    setScore(scoreRef.current);
  };

  // Arrow keys move around the 4-column grid; Enter or Space restores (native button).
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = SERVICES.length;
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + COLS, ArrowUp: i - COLS, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    cells.current[(to + n) % n]?.focus();
  };

  let line = `Services go down at random. Click one to restore it. 10 XP each, up to 100.`;
  if (running) line = "Shift live. Watch for anything marked down. Arrow keys move, Enter restores.";
  else if (played)
    line =
      score >= PATROL_LICENSE ? `Clean shift: ${score} restored. The Patrol license is yours.` : `${score} restored, ${missed} timed out. Restore ${PATROL_LICENSE} in one run for the license.`;

  const down = lit.map((i) => SERVICES[i]).join(", ");

  return (
    <section aria-label="Warm-up 2: incident patrol" className={cx(card, "flex-[1_1_480px]")}>
      <CardHead eyebrow="warm-up 2 of 3 · see it" xp="up to +100 XP" />
      <h3 className="font-display text-[20px] leading-7 font-semibold">Incident patrol. Restore each service before it times out.</h3>
      <div className={cx(mono, "flex flex-wrap gap-6 text-small text-text-secondary tabular-nums max-sm:gap-4")}>
        <span>
          time <strong className="text-text-primary">{time}s</strong>
        </span>
        <span>
          restored <strong className="text-status-success">{score}</strong>
        </span>
        <span>
          timed out <strong className="text-status-incident">{missed}</strong>
        </span>
        <span>
          best <strong className="text-brand-amber">{best}</strong>
        </span>
      </div>
      <div role="group" aria-label="Services" className="grid grid-cols-4 gap-2">
        {SERVICES.map((name, i) => {
          const isLit = lit.includes(i);
          const isFixed = fixed.includes(i);
          return (
            <button
              key={name}
              ref={(el) => {
                cells.current[i] = el;
              }}
              type="button"
              aria-label={`${name}${isLit ? ": down, restore it" : isFixed ? ": restored" : ": running"}`}
              onClick={() => fix(i)}
              onKeyDown={(e) => onKey(e, i)}
              className={cx(
                "flex h-[88px] cursor-pointer flex-col justify-between rounded-[10px] border p-2.5 text-left transition-colors max-sm:h-[76px] max-sm:p-2",
                isLit ? "border-status-incident bg-status-incident/8 text-status-incident" : isFixed ? "border-status-success bg-status-success/7 text-status-success" : "border-border-default bg-bg-base text-text-subtle",
              )}
            >
              <Building2 size={24} strokeWidth={1.5} aria-hidden />
              <span className={cx(mono, "flex items-center justify-between gap-1 text-[11px] tracking-[0.08em] uppercase max-sm:text-[10px] max-sm:tracking-normal")}>
                <span className="truncate">{name}</span>
                <span className={cx(isLit && "motion-safe:animate-[uh-dot_0.6s_steps(1)_infinite]")}>{isLit ? "down" : isFixed ? "fixed" : "ok"}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="sr-only" aria-live="polite">
        {running && down ? `Down: ${down}` : ""}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex-[1_1_220px] text-small text-text-subtle" aria-live="polite">
          {line}
        </p>
        <button type="button" onClick={start} disabled={running} className={buttonClass("secondary", "md")}>
          <Play size={16} aria-hidden />
          {running ? "On shift" : played ? "Run it again" : "Start the patrol"}
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- 3: brief Echo

const BRIEFS = [
  {
    key: "A",
    text: "add retries to the payment webhook. make it robust.",
    ok: false,
    reply: "done. retries on every error, no limit. ship it?",
    head: "Incident.",
    body: "A customer was charged four times. The brief set no limit and no idempotency key, so Echo picked neither.",
  },
  {
    key: "B",
    text: "Retry the payment webhook up to 3 times with exponential backoff. Key each attempt by event id so a retry never charges twice. Send final failures to the dead-letter queue.",
    ok: true,
    reply: "done. 3 retries, backoff, keyed by event id, failures to the dlq. ship it?",
    head: "Good brief.",
    body: "It names the limit, the idempotency key and where failures go. Echo had nothing left to guess. +100 XP",
  },
  {
    key: "C",
    text: "use bullmq for the webhook. you know what to do.",
    ok: false,
    reply: "done. bullmq queue, default settings. ship it?",
    head: "Incident.",
    body: "Default settings retried a charge that was never idempotent. Echo filled the gaps the brief left open.",
  },
];

export function BriefEcho() {
  const { brief: won, setBrief } = useWarmups();
  const [pick, setPick] = useState<number | null>(null);
  const shown = won ? BRIEFS.findIndex((b) => b.ok) : pick;
  const chosen = shown === null ? null : BRIEFS[shown]!;
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const choose = (i: number) => {
    if (won) return;
    setPick(i);
    if (BRIEFS[i]!.ok) {
      setBrief();
      done("brief");
    }
  };
  // Radio-group keys: arrows move focus (and choose, as native radios do).
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const j = (i + d + BRIEFS.length) % BRIEFS.length;
    radios.current[j]?.focus();
    choose(j);
  };
  const focusable = shown ?? 0;
  return (
    <section aria-label="Warm-up 3: brief Echo" className={cx(card, "flex-[1_1_480px]")}>
      <CardHead eyebrow="warm-up 3 of 3 · direct it" xp="+100 XP" />
      <h3 className="font-display text-[20px] leading-7 font-semibold">The payment webhook needs retries. Pick the brief you&apos;d send Echo.</h3>
      <div role="radiogroup" aria-label="Briefs" className="flex flex-col gap-2">
        {BRIEFS.map((b, i) => {
          const on = shown === i;
          return (
            <button
              key={b.key}
              ref={(el) => {
                radios.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={i === focusable ? 0 : -1}
              onClick={() => choose(i)}
              onKeyDown={(e) => onKey(e, i)}
              className={cx(
                "grid cursor-pointer grid-cols-[28px_1fr] gap-3 rounded-[10px] border px-4 py-3 text-left transition-colors",
                on ? (b.ok ? "border-status-success bg-status-success/7" : "border-status-incident bg-status-incident/7") : "border-border-strong bg-bg-base hover:bg-bg-raised",
              )}
            >
              <span
                className={cx(
                  mono,
                  "flex size-7 items-center justify-center rounded-full border border-border-strong text-small",
                  on ? (b.ok ? "text-status-success" : "text-status-incident") : "text-text-secondary",
                )}
              >
                {b.key}
              </span>
              <span className={cx(mono, "text-small leading-5 text-text-primary")}>{b.text}</span>
            </button>
          );
        })}
      </div>
      <div role="status" aria-live="polite" className="flex flex-col gap-4">
        {chosen ? (
          <>
            <EchoSays>{chosen.reply}</EchoSays>
            <Verdict ok={chosen.ok}>
              <strong className={chosen.ok ? "text-status-success" : "text-status-incident"}>{chosen.head}</strong> {chosen.body}
            </Verdict>
          </>
        ) : (
          <p className="text-small text-text-subtle">Echo will do exactly what the brief says, and fill every gap with a confident guess.</p>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the HUD

export function WarmupHud() {
  const { bug, patrolBest, brief } = useWarmups();
  const patrol = patrolBest >= PATROL_LICENSE;
  const xp = (bug ? 100 : 0) + Math.min(100, patrolBest * 10) + (brief ? 100 : 0);
  const rank = xp >= XP_MAX ? "reviewer" : xp >= 100 ? "builder" : "intern";
  const count = +bug + +patrol + +brief;
  let line = "Clear a warm-up to earn its license. 100 XP makes you a warm-up Builder.";
  if (count === 3 && xp >= XP_MAX) line = "All three licenses and 300 XP: a Reviewer's warm-up. Now try the real thing.";
  else if (xp >= 100) line = `${count} of 3 licenses. Reach 300 XP to finish the warm-up as a Reviewer.`;
  return (
    <div
      role="region"
      aria-label="Your warm-up shift"
      className="flex flex-wrap items-center gap-x-10 gap-y-6 rounded-2xl border border-border-default bg-bg-raised px-6 py-5 max-sm:px-4"
    >
      <div className="flex flex-[1_1_260px] flex-col gap-2">
        <Eyebrow>your warm-up shift · practice</Eyebrow>
        <div className="flex flex-wrap items-center gap-4">
          <XPBar value={xp} max={XP_MAX} width={240} />
          <span className="text-small font-medium text-text-secondary tabular-nums" aria-live="polite">
            {xp} / {XP_MAX} XP
          </span>
          <RankChip rank={rank} />
        </div>
        <p className="text-small text-text-subtle">{line}</p>
        <p className="text-small text-text-secondary">
          Warm-ups are practice. Nothing on this page is saved or ranked, and it&apos;s gone when you leave. The real game starts with the first mission.
        </p>
      </div>
      <div className="flex flex-wrap gap-6">
        {(
          [
            ["Spot it", bug],
            ["Patrol", patrol],
            ["Brief it", brief],
          ] as const
        ).map(([label, on]) => (
          <span key={label} className="flex flex-col items-center gap-1.5">
            <LicenseBadge state={on ? "earned" : "locked"} label={label} size={44} />
            <span className={cx(mono, "text-[11px] tracking-[0.08em] uppercase", on ? "text-text-primary" : "text-text-subtle")}>{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
