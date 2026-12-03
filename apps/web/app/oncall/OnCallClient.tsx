"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";
import { api, ApiError } from "@/lib/client/api";
import { track } from "@/lib/client/analytics";
import { useMe } from "@/lib/client/me";
import { TopBar } from "@/components/shell/TopBar";
import { ReviewDiff } from "@/components/mission/ReviewDiff";
import { Button, buttonClass } from "@/components/ui/Button";
import { Cube } from "@/components/ui/Cube";
import { cx } from "@/components/ui/cx";

type Files = Record<string, string>;
interface Candidate {
  attemptId: string;
  missionId: string;
  title: string;
  completedAt: string | null;
  before: Files;
  after: Files;
}
interface Stats {
  correct: number;
  total: number;
}
interface View {
  challenge: { week: number; symptom: string; candidates: Candidate[] } | null;
  answered?: boolean;
  stats: Stats;
}
interface Result {
  correct: boolean;
  counted: boolean;
  answer: { attemptId: string; flaw: { category: string; title: string; explanation: string } };
  stats: Stats;
}

/** On-call week: a degrading building, a symptom, and the player's own past patches. Which one? */
export function OnCallClient() {
  const { me } = useMe();
  const router = useRouter();
  const [view, setView] = useState<View | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (me && !me.user) router.replace("/signin?next=/oncall");
    if (!me?.user) return;
    api<View>("/api/oncall")
      .then(setView)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Couldn't load this week's shift."));
  }, [me, router]);

  async function submit() {
    if (!pick) return;
    setBusy(true);
    try {
      const r = await api<Result>("/api/oncall", { json: { attemptId: pick } });
      setResult(r);
      track("oncall_answered", { correct: r.correct, counted: r.counted });
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't submit.");
    } finally {
      setBusy(false);
    }
  }

  const c = view?.challenge;
  const stats = result?.stats ?? view?.stats;
  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <div className="flex items-center gap-3 border-b border-status-warning/40 bg-bg-surface px-6 py-2.5">
        <span className="size-2.5 rounded-full bg-status-warning motion-safe:animate-[uh-dot_1.6s_ease-in-out_infinite]" aria-hidden />
        <p className="font-mono text-small font-semibold tracking-[0.08em] text-status-warning uppercase">on call · degraded</p>
        {stats && stats.total > 0 && (
          <span className="ml-auto font-mono text-small text-text-secondary">
            {stats.correct} of {stats.total} weekly traces right
          </span>
        )}
      </div>
      <main className="mx-auto max-w-[960px] space-y-8 px-6 py-10">
        {err && <p className="text-status-incident">{err}</p>}
        {!view && !err && (
          <div className="flex justify-center py-20">
            <Cube size={48} pulse label="Loading this week's shift" />
          </div>
        )}
        {view && !c && (
          <section className="space-y-3">
            <h1 className="font-display text-display-sm font-semibold">Quiet week.</h1>
            <p className="text-text-secondary">Nothing in your city is degrading yet. Finish a few more missions with Echo and the on-call shift will have something to trace.</p>
            <Link href="/city/loop" className={buttonClass("primary", "md")}>
              Back to the city
            </Link>
          </section>
        )}
        {c && (
          <>
            <section>
              <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">a building in your city is degrading</p>
              <h1 className="mt-1 font-display text-display-sm font-semibold">{c.symptom}</h1>
              <p className="mt-2 text-text-secondary">
                One of these patches from your past shifts would do this. Which one? Two minutes, no XP, nothing to lose.
                {view?.answered && !result ? " You already answered this week; a new answer won't count." : ""}
              </p>
            </section>

            <section aria-label="Candidate patches">
              <ul className="space-y-2" role="radiogroup" aria-label="Which patch causes it?">
                {c.candidates.map((s) => {
                  const chosen = pick === s.attemptId;
                  const isAnswer = result?.answer.attemptId === s.attemptId;
                  const expanded = open === s.attemptId;
                  const file = Object.keys(s.after)[0] ?? "";
                  return (
                    <li key={s.attemptId} className={cx("overflow-hidden rounded-lg border bg-bg-surface", isAnswer ? "border-status-incident" : chosen ? "border-brand-amber" : "border-border-default")}>
                      <div className="flex items-center gap-3 px-4 py-3">
                        <button
                          role="radio"
                          aria-checked={chosen}
                          disabled={!!result}
                          onClick={() => setPick(s.attemptId)}
                          className={cx("flex size-5 shrink-0 items-center justify-center rounded-full border-2", chosen ? "border-brand-amber" : "border-border-strong")}
                          aria-label={`Blame ${s.title}`}
                        >
                          {chosen && <span className="size-2 rounded-full bg-brand-amber" />}
                        </button>
                        <button className="flex flex-1 items-center justify-between text-left" onClick={() => setOpen(expanded ? null : s.attemptId)} aria-expanded={expanded}>
                          <span>
                            <span className="font-semibold">{s.title}</span>
                            {s.completedAt && <span className="ml-2 text-small text-text-subtle">{new Date(s.completedAt).toLocaleDateString("en", { month: "short", day: "numeric" })}</span>}
                            {isAnswer && <span className="ml-2 rounded-sm border border-status-incident px-1.5 font-mono text-[11px] text-status-incident uppercase">culprit</span>}
                          </span>
                          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </button>
                      </div>
                      {expanded && file && (
                        <div className="max-h-[360px] overflow-auto border-t border-border-default">
                          <ReviewDiff before={s.before[file] ?? ""} after={s.after[file] ?? ""} file={file} flagged={[]} disabled />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            {!result ? (
              <Button onClick={() => void submit()} disabled={!pick || busy}>
                Submit
              </Button>
            ) : (
              <section aria-live="polite" className={cx("space-y-2 rounded-lg border bg-bg-raised p-6", result.correct ? "border-status-success" : "border-status-incident")}>
                <p className={cx("font-display text-heading font-semibold", result.correct ? "text-status-success" : "text-status-incident")}>
                  {result.correct ? "Found it." : "Not that one."}
                </p>
                <p>
                  <span className="font-semibold">{result.answer.flaw.title}.</span> <span className="text-text-secondary">{result.answer.flaw.explanation}</span>
                </p>
                <div className="pt-2">
                  <Link href="/city" className={buttonClass("primary", "md")}>
                    Back to the city
                  </Link>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
