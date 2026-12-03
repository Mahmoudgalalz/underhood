"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { CATEGORY_LABEL, type GauntletVerdict } from "@underhood/game";
import type { FlawCategory } from "@underhood/content/schema";
import { api, ApiError } from "@/lib/client/api";
import { track } from "@/lib/client/analytics";
import { useMe } from "@/lib/client/me";
import { CodeLines } from "@/components/review/CodeLines";
import { TopBar } from "@/components/shell/TopBar";
import { Button, buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";

type Row = { rank: number; handle: string; correct: number; ms: number };
type Board = { week: number; size: number; limitMs: number; runsLeft: number; leaderboard: Row[] };
type Run = { id: string; timed: boolean; limitMs: number; items: { file: string; code: string }[] };
type ItemResult = { flawed: boolean; correct: boolean; verdict: "approve" | "reject" | null; lines: number[]; title: string | null; category: FlawCategory | null; why: string | null };
type Finish = { correct: number; total: number; ms: number; timed: boolean; ranked: boolean; results: ItemResult[]; leaderboard: Row[] };

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function GauntletClient() {
  const { me } = useMe();
  const [board, setBoard] = useState<Board | null>(null);
  const [timed, setTimed] = useState(true);
  const [run, setRun] = useState<Run | null>(null);
  const [verdicts, setVerdicts] = useState<GauntletVerdict[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [deadline, setDeadline] = useState(0);
  const [finish, setFinish] = useState<Finish | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sent = useRef(false);

  const timersOff = !!(me?.user?.settings as { timersOff?: boolean } | undefined)?.timersOff;
  useEffect(() => setTimed(!timersOff), [timersOff]);
  useEffect(() => {
    if (me?.user) api<Board>("/api/gauntlet").then(setBoard, (e: Error) => setErr(e.message));
  }, [me]);

  async function start() {
    setBusy(true);
    setErr("");
    try {
      const r = await api<Run>("/api/gauntlet/start", { json: { timed } });
      sent.current = false;
      setRun(r);
      setVerdicts([]);
      setSelected(null);
      setFinish(null);
      setDeadline(Date.now() + r.limitMs);
      requestAnimationFrame(() => headingRef.current?.focus());
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't start a run. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const submit = useCallback(
    async (all: GauntletVerdict[]) => {
      if (!run || sent.current) return;
      sent.current = true;
      setBusy(true);
      try {
        const f = await api<Finish>(`/api/gauntlet/${run.id}/finish`, { json: { verdicts: all } });
        setFinish(f);
        setBoard((b) => (b ? { ...b, leaderboard: f.leaderboard, runsLeft: Math.max(0, b.runsLeft - 1) } : b));
        track("gauntlet_finished", { correct: f.correct, ms: f.ms });
        requestAnimationFrame(() => headingRef.current?.focus());
      } catch (e) {
        sent.current = false;
        setErr(e instanceof ApiError ? e.message : "Couldn't score the run. Try again.");
      } finally {
        setBusy(false);
      }
    },
    [run],
  );

  function decide(v: GauntletVerdict) {
    if (!run) return;
    const next = [...verdicts, v];
    setVerdicts(next);
    setSelected(null);
    if (next.length >= run.items.length) void submit(next);
  }

  // Time's up: whatever is answered gets scored, the rest count as wrong.
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!run || finish || !run.timed) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [run, finish]);
  useEffect(() => {
    if (run?.timed && !finish && deadline && now >= deadline) void submit(verdicts);
  }, [now, deadline, run, finish, verdicts, submit]);

  if (me && !me.user)
    return (
      <Shell me={me}>
        <h1 className="font-display text-display-sm font-semibold">Review Gauntlet</h1>
        <p className="mt-2 max-w-[60ch] text-text-secondary">Ten diffs, three minutes, a weekly leaderboard. Sign in to run it, so your score is checked and kept.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/signin" className={buttonClass("primary", "md")}>
            Sign in
          </Link>
          <Link href="/daily" className={buttonClass("secondary", "md")}>
            Play today&apos;s Daily Diff
          </Link>
        </div>
      </Shell>
    );

  // ---- results
  if (run && finish)
    return (
      <Shell me={me}>
        <h1 ref={headingRef} tabIndex={-1} className="font-display text-display-sm font-semibold focus:outline-none">
          {finish.correct} of {finish.total} right in {clock(finish.ms)}
        </h1>
        <p className="mt-2 text-text-secondary">
          {finish.ranked
            ? "Counts for this week's leaderboard if it's your best run."
            : finish.timed
              ? "Over the time limit, so it doesn't count for the leaderboard."
              : "Untimed run: practice only, not on the leaderboard."}
        </p>
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)_320px] items-start gap-8 max-lg:grid-cols-1">
          <ol className="space-y-3" aria-label="Your verdicts">
            {finish.results.map((r, i) => (
              <li key={i} className={cx("rounded-lg border p-4", r.correct ? "border-border-default" : "border-status-incident")}>
                <p className="flex items-center gap-2 text-small font-semibold">
                  {r.correct ? <Check size={16} className="text-status-success" aria-hidden /> : <X size={16} className="text-status-incident" aria-hidden />}
                  <span>
                    {i + 1}. {run.items[i]!.file}: {r.flawed ? "flawed" : "clean"}. You {r.verdict === "approve" ? "approved" : r.verdict === "reject" ? "rejected" : "didn't answer"}
                    {r.correct ? ", right." : ", wrong."}
                  </span>
                </p>
                {r.flawed && (
                  <p className="mt-1 text-small text-text-secondary">
                    <span className="font-mono text-status-incident">
                      {r.category ? CATEGORY_LABEL[r.category] : ""} · line{r.lines.length > 1 ? "s" : ""} {r.lines.join(", ")}
                    </span>{" "}
                    {r.why}
                  </p>
                )}
                <details className="mt-2">
                  <summary className="cursor-pointer text-small text-text-subtle">Show the diff</summary>
                  <div className="mt-2">
                    <CodeLines file={run.items[i]!.file} code={run.items[i]!.code} selected={null} reveal={r.lines} />
                  </div>
                </details>
              </li>
            ))}
          </ol>
          <aside className="space-y-4">
            <Leaderboard rows={finish.leaderboard} handle={me?.user?.handle ?? null} />
            <Button onClick={start} disabled={busy || board?.runsLeft === 0} className="w-full">
              Run it again
            </Button>
            {err && <p role="alert" className="text-small text-status-incident">{err}</p>}
          </aside>
        </div>
      </Shell>
    );

  // ---- a run in progress
  if (run) {
    const i = Math.min(verdicts.length, run.items.length - 1);
    const item = run.items[i]!;
    const left = deadline - now;
    return (
      <Shell me={me}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 ref={headingRef} tabIndex={-1} className="font-display text-heading font-semibold focus:outline-none">
            Diff {i + 1} of {run.items.length}
          </h1>
          {run.timed ? (
            <p className={cx("font-mono text-heading tabular-nums", left < 30_000 ? "text-status-incident" : "text-text-primary")} role="timer" aria-label={`${clock(left)} left`}>
              {clock(left)}
            </p>
          ) : (
            <p className="text-small text-text-subtle">Untimed</p>
          )}
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-bg-raised" aria-hidden>
          <div className="h-full bg-brand-amber transition-[width]" style={{ width: `${(verdicts.length / run.items.length) * 100}%` }} />
        </div>
        <p className="mt-4 text-small text-text-secondary">Approve it if it&apos;s clean. If it isn&apos;t, select the flawed line and reject.</p>
        <div className="mt-3 max-w-[820px]">
          <CodeLines key={i} file={item.file} code={item.code} selected={selected} onSelect={(n) => setSelected((s) => (s === n ? null : n))} disabled={busy} />
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => decide({ verdict: "approve" })} disabled={busy}>
            Approve
          </Button>
          <Button variant="danger" onClick={() => selected !== null && decide({ verdict: "reject", line: selected })} disabled={busy || selected === null}>
            {selected === null ? "Reject (select a line)" : `Reject line ${selected}`}
          </Button>
        </div>
        {err && (
          <p role="alert" className="mt-3 text-small text-status-incident">
            {err}{" "}
            <button className="underline" onClick={() => submit(verdicts)}>
              Retry
            </button>
          </p>
        )}
      </Shell>
    );
  }

  // ---- start screen
  return (
    <Shell me={me}>
      <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-10 max-lg:grid-cols-1">
        <section>
          <p className="font-mono text-small text-brand-amber">Review Gauntlet{board ? ` · week ${board.week % 100}` : ""}</p>
          <h1 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-display-sm font-semibold focus:outline-none">
            Ten diffs. Three minutes.
          </h1>
          <p className="mt-3 max-w-[60ch] text-text-secondary">
            Some of Echo&apos;s patches are clean and some hide a flaw. Approve the clean ones. Reject the flawed ones with the right line flagged. Scored on the server;
            your best timed run this week goes on the board.
          </p>
          <label className="mt-6 flex items-start gap-3">
            <input type="checkbox" checked={timed} onChange={(e) => setTimed(e.target.checked)} className="mt-1 size-4 accent-brand-amber" />
            <span>
              <span className="font-semibold">Timed run</span>
              <span className="block text-small text-text-subtle">3 minutes, counts for the leaderboard. Untick it to practise without a clock.</span>
            </span>
          </label>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={start} disabled={busy || !board || board.runsLeft === 0}>
              Start the Gauntlet
            </Button>
            {board && <span className="text-small text-text-subtle">{board.runsLeft} runs left today</span>}
          </div>
          {err && (
            <p role="alert" className="mt-3 text-small text-status-incident">
              {err}
            </p>
          )}
        </section>
        <aside>{board ? <Leaderboard rows={board.leaderboard} handle={me?.user?.handle ?? null} /> : <div className="h-64 animate-pulse rounded-lg bg-bg-surface" />}</aside>
      </div>
    </Shell>
  );
}

function Shell({ me, children }: { me: ReturnType<typeof useMe>["me"]; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <main className="mx-auto max-w-[1200px] px-6 py-10 max-sm:px-4">{children}</main>
    </div>
  );
}

function Leaderboard({ rows, handle }: { rows: Row[]; handle: string | null }) {
  return (
    <section aria-label="This week's leaderboard" className="rounded-lg border border-border-default bg-bg-surface p-4">
      <h2 className="font-semibold">This week</h2>
      {rows.length ? (
        <table className="mt-3 w-full text-small">
          <thead className="text-left text-text-subtle">
            <tr>
              <th scope="col" className="w-8 pb-2 font-medium">
                #
              </th>
              <th scope="col" className="pb-2 font-medium">
                Reviewer
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Right
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Time
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.rank} className={cx("border-t border-border-default", r.handle === handle && "text-brand-amber")}>
                <td className="py-1.5 tabular-nums">{r.rank}</td>
                <td className="py-1.5">
                  <Link href={`/u/${r.handle}`} className="hover:underline">
                    {r.handle}
                  </Link>
                </td>
                <td className="py-1.5 text-right tabular-nums">{r.correct}/10</td>
                <td className="py-1.5 text-right font-mono tabular-nums">{clock(r.ms)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-2 text-small text-text-subtle">No timed runs yet this week. The first one tops the board.</p>
      )}
    </section>
  );
}
