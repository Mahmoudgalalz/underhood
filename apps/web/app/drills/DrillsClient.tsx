"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, X } from "lucide-react";
import { checkDrillOrder, DRILL_DIFFICULTIES, generateDrill, publicDrill, randomDrillSeed, type Drill, type DrillDifficulty, type PublicDrill } from "@underhood/game";
import { useMe } from "@/lib/client/me";
import { api, ApiError } from "@/lib/client/api";
import { track } from "@/lib/client/analytics";
import { TopBar } from "@/components/shell/TopBar";
import { Order } from "@/components/mission/Ownership";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";

type Stats = { correct: number; total: number; streak: number };
type Outcome = { correct: boolean; answer: string[]; why: string; order: string[] };
const GUEST_STATS = "underhood.drills";
const LEVEL_KEY = "underhood.drills.level";

const loadGuestStats = (): Stats => {
  try {
    return { correct: 0, total: 0, streak: 0, ...JSON.parse(localStorage.getItem(GUEST_STATS) ?? "{}") };
  } catch {
    return { correct: 0, total: 0, streak: 0 };
  }
};

/**
 * Endless order drills. Guests play entirely in the browser; signed-in players get each drill from
 * the server by seed (code and shuffled lines only) and the server checks the order.
 */
export function DrillsClient() {
  const { me } = useMe();
  const signedIn = !!me?.user;
  const [level, setLevel] = useState<DrillDifficulty>(2);
  const [drill, setDrill] = useState<PublicDrill | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [stats, setStats] = useState<Stats>({ correct: 0, total: 0, streak: 0 });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const local = useRef<Drill | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const load = useCallback(
    async (d: DrillDifficulty, focus = false) => {
      setOutcome(null);
      setProblem(null);
      const seed = randomDrillSeed();
      try {
        if (signedIn) {
          const res = await api<{ drill: PublicDrill }>(`/api/drills/${seed}?difficulty=${d}`);
          local.current = null;
          setDrill(res.drill);
          setOrder(res.drill.options);
        } else {
          const full = generateDrill(seed, d);
          local.current = full;
          setDrill(publicDrill(full));
          setOrder(full.options);
        }
        if (focus) requestAnimationFrame(() => headingRef.current?.focus());
      } catch (e) {
        setProblem((e as Error).message);
      }
    },
    [signedIn],
  );

  useEffect(() => {
    if (!me) return;
    const saved = Number(localStorage.getItem(LEVEL_KEY));
    const d = (saved === 1 || saved === 2 || saved === 3 ? saved : 2) as DrillDifficulty;
    setLevel(d);
    if (me.user) void api<{ stats: Stats }>("/api/drills").then((r) => setStats(r.stats)).catch(() => {});
    else setStats(loadGuestStats());
    void load(d);
  }, [me, load]);

  const pickLevel = (d: DrillDifficulty) => {
    setLevel(d);
    localStorage.setItem(LEVEL_KEY, String(d));
    void load(d);
  };

  const submit = async () => {
    if (!drill || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      let out: Outcome;
      if (signedIn) {
        const res = await api<{ correct: boolean; answer: string[]; why: string; stats: Stats }>(`/api/drills/${drill.seed}`, { json: { difficulty: drill.difficulty, order } });
        out = { correct: res.correct, answer: res.answer, why: res.why, order };
        setStats(res.stats);
      } else {
        const full = local.current!;
        const correct = checkDrillOrder(full.answer, order);
        out = { correct, answer: full.answer, why: full.why, order };
        const next = { correct: stats.correct + +correct, total: stats.total + 1, streak: correct ? stats.streak + 1 : 0 };
        setStats(next);
        localStorage.setItem(GUEST_STATS, JSON.stringify(next));
      }
      setOutcome(out);
      track("drill_answered", { correct: out.correct, difficulty: drill.difficulty });
      requestAnimationFrame(() => nextRef.current?.focus());
    } catch (e) {
      setProblem(e instanceof ApiError && e.status === 429 ? "One drill at a time. Try again in a second." : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <main className="mx-auto max-w-[880px] px-6 py-10">
        <Link href="/city/loop" className="mb-4 inline-flex items-center gap-1 text-small text-text-secondary hover:text-text-primary">
          <ArrowLeft size={14} /> The Loop
        </Link>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">practice · own it</p>
            <h1 className="font-display text-display-sm font-semibold">Order drills</h1>
            <p className="max-w-[560px] text-text-secondary">
              Read the snippet, then put the lines in the order they print. Every template was run in the sandbox; its output is the answer key.
            </p>
          </div>
          <dl className="flex gap-6 font-mono text-small" aria-label="Your drill stats">
            <div>
              <dt className="text-[11px] tracking-[0.08em] text-text-subtle uppercase">correct</dt>
              <dd className="text-text-primary">
                {stats.correct}/{stats.total}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] tracking-[0.08em] text-text-subtle uppercase">streak</dt>
              <dd className="text-brand-amber">{stats.streak}</dd>
            </div>
          </dl>
        </div>

        <div role="radiogroup" aria-label="Difficulty" className="mb-6 inline-flex rounded-md border border-border-strong p-1">
          {DRILL_DIFFICULTIES.map((d) => (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={level === d.id}
              onClick={() => pickLevel(d.id)}
              className={cx("h-8 rounded-sm px-3 text-small", level === d.id ? "bg-brand-amber text-text-on-amber" : "text-text-secondary hover:bg-bg-raised")}
            >
              {d.label}
              <span className="sr-only"> ({d.lines[0]} to {d.lines[1]} lines)</span>
            </button>
          ))}
        </div>

        {!signedIn && me && <p className="mb-4 text-small text-text-subtle">Playing as a guest: your stats stay in this browser.</p>}
        {problem && (
          <p role="alert" className="mb-4 rounded-md border border-status-incident px-3 py-2 text-small text-status-incident">
            {problem}
          </p>
        )}

        {drill ? (
          <section className="rounded-lg border border-border-default bg-bg-surface p-5" aria-labelledby="drill-heading">
            <h2 id="drill-heading" ref={headingRef} tabIndex={-1} className="mb-3 text-body font-semibold outline-none">
              What does this print, first to last?
            </h2>
            <pre className="mb-4 overflow-auto rounded-md bg-bg-base p-4 font-mono text-code text-text-primary">{drill.code}</pre>
            {!outcome ? (
              <>
                <p className="mb-2 text-small text-text-secondary">Move each line up or down. The list reads first to last.</p>
                <Order options={order} onChange={setOrder} />
                <div className="mt-4 flex justify-end">
                  <Button onClick={submit} disabled={busy}>
                    Lock in the order
                  </Button>
                </div>
              </>
            ) : (
              <DrillOutcome outcome={outcome} />
            )}
            {outcome && (
              <div className="mt-5 flex justify-end">
                <Button ref={nextRef} onClick={() => load(level, true)}>
                  Next drill
                </Button>
              </div>
            )}
          </section>
        ) : (
          !problem && <p className="text-text-secondary">Loading a drill…</p>
        )}
      </main>
    </div>
  );
}

/** The real order next to the player's, with the one-line why. */
function DrillOutcome({ outcome }: { outcome: Outcome }) {
  return (
    <div aria-live="polite">
      <p className={cx("mb-3 flex items-center gap-2 font-semibold", outcome.correct ? "text-status-success" : "text-status-incident")}>
        {outcome.correct ? <Check size={18} aria-hidden /> : <X size={18} aria-hidden />}
        {outcome.correct ? "Right order." : "Not quite. Here is the real order."}
      </p>
      <table className="mb-4 font-mono text-code">
        <caption className="sr-only">Real order compared with yours</caption>
        <thead>
          <tr className="text-left text-[11px] tracking-[0.08em] text-text-subtle uppercase">
            <th scope="col" className="pr-6 font-normal">#</th>
            <th scope="col" className="pr-6 font-normal">printed</th>
            <th scope="col" className="font-normal">you said</th>
          </tr>
        </thead>
        <tbody>
          {outcome.answer.map((line, i) => {
            const same = outcome.order[i] === line;
            return (
              <tr key={line}>
                <td className="pr-6 text-text-subtle">{i + 1}</td>
                <td className="pr-6 text-text-primary">{line}</td>
                <td className={same ? "text-status-success" : "text-status-incident"}>
                  {outcome.order[i]}
                  <span className="sr-only">{same ? " (matches)" : " (different)"}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-small text-text-secondary">
        <span className="font-semibold text-text-primary">Why: </span>
        {outcome.why}
      </p>
    </div>
  );
}
