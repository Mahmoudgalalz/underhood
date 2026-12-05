"use client";
/**
 * The landing's live cards, fetched on the client so the page itself stays static:
 * this week's challenge (GET /api/challenges) and the weekly XP board (GET /api/leaderboard).
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Flag, Trophy } from "lucide-react";
import { api } from "@/lib/client/api";
import { LeaderboardSkeleton, LeaderboardTable } from "../social/LeaderboardTable";
import { buttonClass } from "../ui/Button";
import { cx } from "../ui/cx";
import { Eyebrow } from "./Eyebrow";

const card = "flex min-w-0 flex-[1_1_420px] flex-col gap-5 rounded-2xl border border-border-default bg-bg-surface p-6 max-sm:p-4";

/** Mirrors publicChallenge() in lib/challenges-server.ts (the fields used here). */
type Kind = "review" | "mission" | "speedrun";
type Current = {
  slug: string;
  title: string;
  summary: string;
  kind: Kind;
  startsAt: number;
  endsAt: number;
  parMinutes: number | null;
  review: { count: number; timeLimitSec: number; maxAttempts: number } | null;
};
type Lists = { current: Current | null; upcoming: { slug: string; title: string; startsAt: number }[] };

const KIND: Record<Kind, string> = { review: "review set", mission: "best mission score", speedrun: "speedrun" };

function kindFacts(c: Current) {
  if (c.kind === "review" && c.review)
    return `A review set: ${c.review.count} snippets in ${Math.round(c.review.timeLimitSec / 60)} minutes, ${c.review.maxAttempts} ${c.review.maxAttempts === 1 ? "run" : "runs"}. Same set for everyone.`;
  if (c.kind === "speedrun") return `A speedrun: pass one mission as fast as you can${c.parMinutes ? `, par ${c.parMinutes} minutes` : ""}. Same mission for everyone.`;
  return "Best mission score: play one mission, your best run counts. Same mission for everyone.";
}

const fmtWhen = (ms: number) =>
  `${new Date(ms).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false })} UTC`;

/** Days, hours, minutes and seconds left until `to`, ticking each second. */
function useCountdown(to: number | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (to === null) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [to]);
  if (to === null || now === null) return null;
  const s = Math.max(0, Math.floor((to - now) / 1000));
  return [
    { k: "days", v: Math.floor(s / 86400) },
    { k: "hours", v: Math.floor(s / 3600) % 24 },
    { k: "mins", v: Math.floor(s / 60) % 60 },
    { k: "secs", v: s % 60 },
  ];
}

function Clock({ to, label }: { to: number; label: string }) {
  const parts = useCountdown(to);
  return (
    <div role="timer" aria-label={label} className="grid grid-cols-4 gap-2 tabular-nums">
      {(parts ?? [{ k: "days" }, { k: "hours" }, { k: "mins" }, { k: "secs" }]).map((c) => (
        <div key={c.k} className="flex flex-col items-center gap-1 rounded-[10px] border border-border-default bg-bg-base p-3 max-sm:p-2">
          <span className="font-mono text-[28px] leading-9 text-text-primary max-sm:text-[22px]" aria-hidden>
            {"v" in c ? String(c.v).padStart(2, "0") : "--"}
          </span>
          <span className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase" aria-hidden>
            {c.k}
          </span>
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

const Fact = ({ icon: Icon, children }: { icon: typeof Flag; children: React.ReactNode }) => (
  <div className="flex items-start gap-3 text-text-secondary">
    <Icon size={20} aria-hidden className="mt-0.5 shrink-0" />
    <p className="text-[15px] leading-6 text-text-primary">{children}</p>
  </div>
);

export function WeeklyCard() {
  const [data, setData] = useState<Lists | null | "error">(null);
  useEffect(() => {
    let live = true;
    api<Lists>("/api/challenges").then(
      (d) => live && setData(d),
      () => live && setData("error"),
    );
    return () => {
      live = false;
    };
  }, []);

  if (data === null)
    return (
      <div className={card} role="status" aria-label="Loading this week's challenge">
        <span className="h-3 w-40 rounded-sm bg-bg-raised motion-safe:animate-pulse" />
        <span className="h-8 w-3/4 rounded-sm bg-bg-raised motion-safe:animate-pulse" />
        <span className="h-4 w-full rounded-sm bg-bg-raised motion-safe:animate-pulse" />
        <span className="h-[86px] w-full rounded-[10px] bg-bg-raised motion-safe:animate-pulse" />
      </div>
    );

  const current = data === "error" ? null : data.current;
  const next = data === "error" ? null : (data.upcoming[0] ?? null);

  if (current) {
    const ends = fmtWhen(current.endsAt);
    return (
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Eyebrow>this week · {KIND[current.kind]}</Eyebrow>
          <span className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.08em] text-status-success uppercase">
            <span aria-hidden className="size-2 rounded-full bg-status-success" />
            live
          </span>
        </div>
        <h3 className="font-display text-[28px] leading-9 font-semibold text-balance">{current.title}</h3>
        <div className="flex flex-col gap-3">
          {current.summary && <Fact icon={Flag}>{current.summary}</Fact>}
          <Fact icon={Check}>{kindFacts(current)}</Fact>
          <Fact icon={Trophy}>Its own standings: best score first, ties go to the faster time. Ends {ends}.</Fact>
        </div>
        <Clock to={current.endsAt} label={`Ends ${ends}`} />
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/challenges/${current.slug}`} className={buttonClass("primary", "md")}>
            <Flag size={16} aria-hidden />
            Join this week&apos;s shift
          </Link>
          <span className="text-small text-text-subtle">Free. Sign in to enter.</span>
        </div>
      </div>
    );
  }

  if (next) {
    const opens = fmtWhen(next.startsAt);
    return (
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Eyebrow>next weekly challenge</Eyebrow>
          <span className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.08em] text-status-warning uppercase">
            <span aria-hidden className="size-2 rounded-full bg-status-warning" />
            opens {opens}
          </span>
        </div>
        <h3 className="font-display text-[28px] leading-9 font-semibold text-balance">{next.title}</h3>
        <Fact icon={Check}>Each challenge is a review set, a best mission score or a speedrun, with its own standings.</Fact>
        <Clock to={next.startsAt} label={`Opens ${opens}`} />
        <div className="flex flex-wrap items-center gap-3">
          <Link href={`/challenges/${next.slug}`} className={buttonClass("primary", "md")}>
            <Flag size={16} aria-hidden />
            See the challenge
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={card}>
      <Eyebrow>weekly challenge</Eyebrow>
      <h3 className="font-display text-[28px] leading-9 font-semibold">A new challenge most Mondays</h3>
      <Fact icon={Check}>Each one is a review set, a best mission score or a speedrun. Everyone plays the same one, with its own standings.</Fact>
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/challenges" className={buttonClass("primary", "md")}>
          <Flag size={16} aria-hidden />
          See the challenges
        </Link>
        <span className="text-small text-text-subtle">Past results and winners are there too.</span>
      </div>
    </div>
  );
}

type BoardRow = { place: number | null; handle: string | null; avatarSeed: string; rank: string; score: number };

export function WeeklyBoard() {
  const [rows, setRows] = useState<BoardRow[] | null | "error">(null);
  useEffect(() => {
    let live = true;
    api<{ rows: BoardRow[] }>("/api/leaderboard?window=week").then(
      (b) => live && setRows(b.rows.slice(0, 5)),
      () => live && setRows("error"),
    );
    return () => {
      live = false;
    };
  }, []);
  return (
    <div id="board" className={cx(card, "scroll-mt-20 gap-4")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Eyebrow>leaderboard · this week</Eyebrow>
        <span className="text-small text-text-subtle">Resets Monday 00:00 UTC</span>
      </div>
      {rows === null ? (
        <LeaderboardSkeleton rows={5} />
      ) : rows === "error" || rows.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-border-default px-4 py-8 text-center">
          <p className="font-display text-[20px] leading-7 font-semibold">{rows === "error" ? "The board didn't load." : "The board is open."}</p>
          <p className="mt-1 text-small text-text-secondary">
            {rows === "error" ? "Try again in a minute, or open the full leaderboard." : "Nobody has earned XP this week yet. Play a mission and you could top it."}
          </p>
        </div>
      ) : (
        <LeaderboardTable
          caption="Top five this week, by XP earned since Monday"
          scoreLabel="XP"
          rows={rows.map((r, i) => ({ id: r.handle ?? `row-${i}`, place: r.place, handle: r.handle, avatarSeed: r.avatarSeed, rank: r.rank, score: r.score.toLocaleString("en") }))}
        />
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
        <p className="text-small text-text-subtle">XP earned in the game since Monday. Warm-ups on this page don&apos;t count.</p>
        <Link href="/leaderboard" className="text-small font-semibold text-brand-amber hover:underline">
          Full leaderboard <span aria-hidden>→</span>
        </Link>
      </div>
    </div>
  );
}
