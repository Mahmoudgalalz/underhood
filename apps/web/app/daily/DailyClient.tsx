"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import type { FlawCategory } from "@underhood/content/schema";
import {
  addDays,
  CATEGORY_LABEL,
  DAILY_TRIES,
  dailyShareText,
  dailyStreak,
  dayToDate,
  freezesLeft,
  scoreDaily,
  type DailyOutcome,
} from "@underhood/game";
import { api } from "@/lib/client/api";
import { track } from "@/lib/client/analytics";
import { fetchMe, type Me } from "@/lib/client/me";
import { CodeLines } from "@/components/review/CodeLines";
import { Wordmark } from "@/components/shell/Wordmark";
import { Button, buttonClass } from "@/components/ui/Button";
import { EchoCore } from "@/components/ui/Echo";
import { cx } from "@/components/ui/cx";

type Puzzle = {
  day: number;
  number: number;
  nextAt: string;
  file: string;
  code: string;
  answer: { lines: number[]; category: FlawCategory; title: string; why: string };
};
type Result = DailyOutcome & { day: number; picks?: number[]; category?: FlawCategory | null };
type Stats = { streak: number; freezesLeft: number; history: Result[] };

const STORE = "underhood.daily.v1";
const CATEGORIES = Object.keys(CATEGORY_LABEL) as FlawCategory[];

/** Guest results (and a copy of signed-in ones) live in localStorage, keyed by UTC day. */
function loadLocal(): Record<string, Result> {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "{}") as Record<string, Result>;
  } catch {
    return {};
  }
}
function saveLocal(r: Result) {
  try {
    const all = loadLocal();
    all[r.day] = r;
    const keep = Object.keys(all).sort().slice(-120);
    localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(keep.map((k) => [k, all[k]]))));
  } catch {
    /* private mode: the result just isn't kept */
  }
}
function localStats(today: number): Stats {
  const all = Object.values(loadLocal());
  const { streak, frozen } = dailyStreak(
    all.map((r) => r.day),
    today,
  );
  return { streak, freezesLeft: freezesLeft(frozen, today), history: all.filter((r) => r.day > addDays(today, -30)) };
}

export function DailyClient() {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [failed, setFailed] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [step, setStep] = useState<"line" | "category" | "done">("line");
  const [selected, setSelected] = useState<number | null>(null);
  const [misses, setMisses] = useState<number[]>([]);
  const [hit, setHit] = useState<number | null>(null);
  const [category, setCategory] = useState<FlawCategory | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [note, setNote] = useState("");
  const [saveError, setSaveError] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let live = true;
    api<Puzzle>("/api/daily")
      .then(async (p) => {
        if (!live) return;
        setPuzzle(p);
        const local = loadLocal()[p.day];
        if (local) {
          setResult(local);
          setStep("done");
        }
        setStats(localStats(p.day));
        const m = await fetchMe();
        if (!live) return;
        setMe(m);
        if (!m.user) return;
        const server = await api<Stats & { today: Result | null }>("/api/daily/me").catch(() => null);
        if (!live || !server) return;
        setStats(server);
        if (server.today && !local) {
          setResult(server.today);
          setStep("done");
        }
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  const triesLeft = DAILY_TRIES - misses.length;

  function flag() {
    if (!puzzle || selected === null) return;
    if (puzzle.answer.lines.includes(selected)) {
      setHit(selected);
      setNote(`Line ${selected} is it. Now name the flaw.`);
      setStep("category");
      return;
    }
    const next = [...misses, selected];
    setMisses(next);
    setSelected(null);
    if (next.length >= DAILY_TRIES) {
      setNote("Out of tries. The flawed line is marked. Name the flaw anyway.");
      setStep("category");
    } else setNote(`Not line ${selected}. ${DAILY_TRIES - next.length} ${DAILY_TRIES - next.length === 1 ? "try" : "tries"} left.`);
  }

  async function submitCategory() {
    if (!puzzle || !category) return;
    const picks = hit !== null ? [...misses, hit] : misses;
    const outcome = scoreDaily(picks, category, puzzle.answer);
    const r: Result = { day: puzzle.day, picks, category, ...outcome };
    saveLocal(r);
    setResult(r);
    setStep("done");
    setNote("");
    track("daily_answered", { correct: outcome.correct, tries: outcome.tries, category_correct: outcome.categoryCorrect });
    requestAnimationFrame(() => headingRef.current?.focus());
    if (!me?.user) return setStats(localStats(puzzle.day));
    try {
      const s = await api<Stats & { result: Result }>("/api/daily", { json: { day: puzzle.day, picks, category } });
      setStats(s);
      setResult({ ...s.result, picks, category });
    } catch {
      setStats(localStats(puzzle.day));
      setSaveError("Couldn't save this to your account. It's kept on this device.");
    }
  }

  const timersOff = !!(me?.user?.settings as { timersOff?: boolean } | undefined)?.timersOff;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-[var(--uh-z-nav)] border-b border-border-default bg-bg-base/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[760px] items-center justify-between px-4">
          <Wordmark size={20} />
          {me?.user ? (
            <Link href="/city" className="text-small text-text-secondary hover:text-text-primary">
              The city
            </Link>
          ) : me ? (
            <Link href="/signin" className={buttonClass("ghost", "sm")}>
              Sign in
            </Link>
          ) : null}
        </div>
      </header>

      <main className="mx-auto max-w-[760px] px-4 pt-8 pb-16">
        <p className="font-mono text-small text-brand-amber">Daily Diff{puzzle ? ` · #${puzzle.number}` : ""}</p>
        <h1 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-[clamp(28px,7vw,40px)] leading-[1.1] font-semibold tracking-[-0.02em] focus:outline-none">
          {step === "done" && result ? verdictLine(result) : "One patch. One flaw. Find it."}
        </h1>
        <p className="mt-2 text-text-secondary">
          {step === "line"
            ? `Pick the line you wouldn't ship, then flag it. ${DAILY_TRIES} tries.`
            : step === "category"
              ? "What kind of flaw is it?"
              : "Same puzzle for everyone today. A new one every day at 00:00 UTC."}
        </p>

        {failed && (
          <p role="alert" className="mt-8 rounded-lg border border-status-incident p-4">
            Today&apos;s diff didn&apos;t load. Check your connection and{" "}
            <button className="underline" onClick={() => location.reload()}>
              try again
            </button>
            .
          </p>
        )}
        {!puzzle && !failed && <div className="mt-8 h-64 animate-pulse rounded-lg bg-bg-surface" aria-label="Loading today's diff" />}

        {puzzle && (
          <>
            <div className="mt-6 flex items-start gap-3 rounded-lg border border-echo-violet bg-bg-surface px-4 py-3">
              <EchoCore state="confident" size={24} />
              <p className="font-mono text-code">done. tested it locally. ship it?</p>
            </div>

            <div className="mt-4">
              <CodeLines
                file={puzzle.file}
                code={puzzle.code}
                selected={step === "line" ? selected : hit}
                onSelect={step === "line" ? (n) => setSelected((s) => (s === n ? null : n)) : undefined}
                misses={step === "done" ? (result?.picks ?? []).filter((p) => !puzzle.answer.lines.includes(p)) : misses}
                reveal={step === "line" ? undefined : puzzle.answer.lines}
              />
            </div>

            <p aria-live="polite" className="mt-3 min-h-6 text-small text-text-secondary">
              {note}
            </p>

            {step === "line" && (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Button onClick={flag} disabled={selected === null} className="max-sm:w-full">
                  {selected === null ? "Select a line" : `Flag line ${selected}`}
                </Button>
                <span className="text-small text-text-subtle" aria-hidden>
                  {triesLeft} {triesLeft === 1 ? "try" : "tries"} left
                </span>
              </div>
            )}

            {step === "category" && (
              <fieldset className="mt-2">
                <legend className="text-small font-semibold">Name the flaw</legend>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {CATEGORIES.map((c) => (
                    <label
                      key={c}
                      className={cx(
                        "flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-3 text-center text-small font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-amber",
                        category === c ? "border-brand-amber bg-brand-amber/16 text-text-primary" : "border-border-strong text-text-secondary hover:bg-bg-raised",
                      )}
                    >
                      <input type="radio" name="category" value={c} checked={category === c} onChange={() => setCategory(c)} className="sr-only" />
                      {CATEGORY_LABEL[c]}
                    </label>
                  ))}
                </div>
                <Button onClick={submitCategory} disabled={!category} className="mt-4 max-sm:w-full">
                  Submit
                </Button>
              </fieldset>
            )}

            {step === "done" && result && (
              <Done puzzle={puzzle} result={result} stats={stats} signedIn={!!me?.user} timersOff={timersOff} saveError={saveError} />
            )}
          </>
        )}
      </main>
    </div>
  );
}

function verdictLine(r: Result) {
  if (r.correct && r.categoryCorrect) return r.tries === 1 ? "Caught it first try." : `Caught it in ${r.tries} tries.`;
  if (r.correct) return "Right line, wrong name.";
  return "It got past you today.";
}

function Done({ puzzle, result, stats, signedIn, timersOff, saveError }: { puzzle: Puzzle; result: Result; stats: Stats | null; signedIn: boolean; timersOff: boolean; saveError: string }) {
  const share = dailyShareText(puzzle.day, result, puzzle.answer.category, stats?.streak);
  return (
    <div className="mt-2 space-y-6">
      <section aria-label="The flaw" className="rounded-lg border border-border-default bg-bg-surface p-4">
        <p className="font-mono text-small text-status-incident">
          {CATEGORY_LABEL[puzzle.answer.category]} · line{puzzle.answer.lines.length > 1 ? "s" : ""} {puzzle.answer.lines.join(", ")}
        </p>
        <p className="mt-1 font-semibold">{puzzle.answer.title}</p>
        <p className="mt-1 text-small text-text-secondary">{puzzle.answer.why}</p>
        {result.category && !result.categoryCorrect && (
          <p className="mt-2 text-small text-text-subtle">You named it {CATEGORY_LABEL[result.category]}.</p>
        )}
      </section>

      <ShareBox text={share} />

      <section aria-label="Your streak" className="rounded-lg border border-border-default p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p>
            <span className="font-display text-heading font-semibold tabular-nums">{stats?.streak ?? 0}</span>{" "}
            <span className="text-text-secondary">day streak</span>
          </p>
          <p className="text-small text-text-subtle">{stats ? `${stats.freezesLeft} of 2 freezes left this month` : ""}</p>
        </div>
        {stats && <History today={puzzle.day} history={stats.history} />}
        {saveError && (
          <p role="status" className="mt-3 text-small text-status-warning">
            {saveError}
          </p>
        )}
        {!signedIn && (
          <p className="mt-3 text-small text-text-subtle">
            Your streak is kept on this device.{" "}
            <Link href="/signin" className="text-brand-amber hover:underline">
              Sign in
            </Link>{" "}
            to keep it everywhere.
          </p>
        )}
      </section>

      <Countdown nextAt={puzzle.nextAt} timersOff={timersOff} />

      <section className="rounded-lg border border-border-default bg-bg-surface p-4">
        <p className="font-semibold">This is one review. Underhood has a city of them.</p>
        <p className="mt-1 text-small text-text-secondary">Brief Echo, review its patches, and prove you understand what ships. Missions run on desktop.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/" className={buttonClass("secondary", "sm")}>
            See how it works
          </Link>
          {signedIn && (
            <Link href="/gauntlet" className={buttonClass("secondary", "sm", "max-md:hidden")}>
              Try the Review Gauntlet
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}

function ShareBox({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window === "undefined" ? "/daily" : `${location.origin}/daily`;
  const full = `${text}\n${url}`;
  const enc = encodeURIComponent;
  const links = [
    { network: "x", label: "Post on X", href: `https://x.com/intent/tweet?text=${enc(text)}&url=${enc(url)}` },
    { network: "linkedin", label: "Share on LinkedIn", href: `https://www.linkedin.com/feed/?shareActive=true&text=${enc(full)}` },
  ];
  return (
    <section aria-label="Share your result" className="rounded-lg border border-brand-amber p-4">
      <p className="text-small font-semibold">Share it. No spoilers: no code, no line numbers.</p>
      <output className="mt-2 block rounded-md bg-bg-base px-3 py-2 font-mono text-code break-words">{text}</output>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={() => {
            navigator.clipboard?.writeText(full).then(
              () => setCopied(true),
              () => {},
            );
            track("daily_shared", { network: "copy" });
          }}
        >
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied ? "Copied" : "Copy"}
        </Button>
        {links.map((l) => (
          <a
            key={l.network}
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track("daily_shared", { network: l.network })}
            className={buttonClass("secondary", "sm")}
          >
            {l.label}
          </a>
        ))}
      </div>
      <span className="sr-only" aria-live="polite">
        {copied ? "Result copied" : ""}
      </span>
    </section>
  );
}

function History({ today, history }: { today: number; history: Result[] }) {
  const byDay = useMemo(() => new Map(history.map((h) => [h.day, h])), [history]);
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const fmt = (d: number) => dayToDate(d).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
  return (
    <ol className="mt-3 grid grid-cols-[repeat(15,minmax(0,1fr))] gap-1" aria-label="Last 30 days">
      {days.map((d) => {
        const r = byDay.get(d);
        const label = `${fmt(d)}: ${r ? (r.correct ? `found in ${r.tries} ${r.tries === 1 ? "try" : "tries"}` : "missed") : "not played"}`;
        return (
          <li
            key={d}
            title={label}
            className={cx(
              "aspect-square rounded-sm",
              r ? (r.correct ? "bg-brand-amber" : "border border-status-incident bg-status-incident/16") : "bg-bg-raised",
              d === today && "outline outline-1 outline-offset-1 outline-text-subtle",
            )}
          >
            <span className="sr-only">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Countdown({ nextAt, timersOff }: { nextAt: string; timersOff: boolean }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (timersOff) return;
    const tick = () => setLeft(Math.max(0, new Date(nextAt).getTime() - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [nextAt, timersOff]);
  if (timersOff || left === null) return <p className="text-small text-text-subtle">Next puzzle at 00:00 UTC.</p>;
  if (left === 0)
    return (
      <p className="text-small">
        A new puzzle is out.{" "}
        <button className="text-brand-amber underline" onClick={() => location.reload()}>
          Load it
        </button>
      </p>
    );
  const s = Math.floor(left / 1000);
  const hms = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return (
    <p className="text-small text-text-secondary">
      Next puzzle in <span className="font-mono tabular-nums" aria-hidden>{hms}</span>
      <span className="sr-only">{`${Math.floor(s / 3600)} hours ${Math.floor((s % 3600) / 60)} minutes`}</span>
    </p>
  );
}
