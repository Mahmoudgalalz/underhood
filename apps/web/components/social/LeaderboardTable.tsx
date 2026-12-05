import type { ReactNode } from "react";
import Link from "next/link";
import { Avatar } from "../ui/Avatar";
import { RankChip } from "../ui/Game";
import { cx } from "../ui/cx";

/**
 * Reusable leaderboard pieces: a table (place, avatar, handle, optional rank chip and level, one
 * or two score columns), a podium for the top three, and a loading skeleton. Data-agnostic, so
 * the XP boards (/leaderboard) and weekly challenges can share them.
 */
export interface LeaderboardEntry {
  /** Stable React key (user id or handle). */
  id: string;
  /** 1-based place; null for "not ranked yet". */
  place: number | null;
  handle: string | null;
  avatarSeed: string;
  avatarImage?: string | null;
  /** The ranked value, formatted (e.g. "1,240"). */
  score: ReactNode;
  /** An optional second value (e.g. a tie-breaker or time). */
  detail?: ReactNode;
  /** Rank name for RankChip and level number; columns appear when any row has them. */
  rank?: string;
  level?: number;
  /** The signed-in player's own row: highlighted, and labeled for screen readers. */
  me?: boolean;
  /** Shown on the player's own row when they're off the public boards. */
  note?: ReactNode;
}

const th = "whitespace-nowrap px-3 py-2 text-left font-mono text-[11px] font-medium tracking-[0.08em] text-text-subtle uppercase";
const td = "px-3 py-2.5 align-middle";

export function placeLabel(place: number | null) {
  return place === null ? "–" : `${place}`;
}

function Player({ e, size = 28 }: { e: LeaderboardEntry; size?: number }) {
  const name = e.handle ?? "you";
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar seed={e.avatarSeed} image={e.avatarImage} size={size} />
      {e.handle ? (
        <Link href={`/u/${e.handle}`} className="truncate font-semibold underline-offset-4 hover:underline">
          {name}
        </Link>
      ) : (
        <span className="truncate font-semibold">{name}</span>
      )}
      {e.me && <span className="shrink-0 rounded-sm bg-brand-amber px-1.5 font-mono text-[10px] leading-4 tracking-[0.08em] text-text-on-amber uppercase">you</span>}
    </span>
  );
}

export function LeaderboardTable({
  rows,
  pinned,
  caption,
  scoreLabel,
  detailLabel,
  className,
}: {
  rows: LeaderboardEntry[];
  /** The player's own row, pinned to the bottom when it isn't in `rows`. */
  pinned?: LeaderboardEntry | null;
  /** Read by screen readers as the table's name. */
  caption: string;
  scoreLabel: string;
  detailLabel?: string;
  className?: string;
}) {
  const all = pinned ? [...rows, pinned] : rows;
  const showRank = all.some((r) => r.rank);
  const showLevel = all.some((r) => r.level !== undefined);
  const row = (e: LeaderboardEntry, isPinned = false) => (
    <tr
      key={`${isPinned ? "pin-" : ""}${e.id}`}
      aria-current={e.me ? "true" : undefined}
      className={cx(
        "border-t border-border-default",
        e.me && !isPinned && "bg-bg-raised shadow-[inset_3px_0_0_var(--uh-color-brand-amber)]",
        isPinned && "sticky bottom-0 bg-bg-raised shadow-[inset_3px_0_0_var(--uh-color-brand-amber),inset_0_2px_0_var(--uh-color-brand-amber)]",
      )}
    >
      <th scope="row" className={cx(td, "w-14 text-left font-mono font-medium tabular-nums", e.me ? "text-brand-amber" : "text-text-secondary")}>
        {placeLabel(e.place)}
        {e.me && <span className="sr-only"> (you)</span>}
      </th>
      <td className={cx(td, "max-w-0 w-full")}>
        <Player e={e} />
        {e.note && <span className="mt-0.5 block text-[12px] text-text-subtle">{e.note}</span>}
      </td>
      {showRank && <td className={cx(td, "max-sm:hidden")}>{e.rank && <RankChip rank={e.rank} />}</td>}
      {showLevel && <td className={cx(td, "whitespace-nowrap font-mono text-small tabular-nums text-text-secondary max-sm:hidden")}>{e.level !== undefined ? `Lv ${e.level}` : ""}</td>}
      {detailLabel && <td className={cx(td, "whitespace-nowrap text-right font-mono text-small tabular-nums text-text-secondary")}>{e.detail}</td>}
      <td className={cx(td, "whitespace-nowrap text-right font-mono font-semibold tabular-nums")}>{e.score}</td>
    </tr>
  );
  return (
    <table className={cx("w-full border-collapse text-small", className)}>
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <th scope="col" className={th}>
            #
          </th>
          <th scope="col" className={th}>
            Player
          </th>
          {showRank && (
            <th scope="col" className={cx(th, "max-sm:hidden")}>
              Rank
            </th>
          )}
          {showLevel && (
            <th scope="col" className={cx(th, "max-sm:hidden")}>
              Level
            </th>
          )}
          {detailLabel && (
            <th scope="col" className={cx(th, "text-right")}>
              {detailLabel}
            </th>
          )}
          <th scope="col" className={cx(th, "text-right")}>
            {scoreLabel}
          </th>
        </tr>
      </thead>
      <tbody>{rows.map((e) => row(e))}</tbody>
      {pinned && <tfoot>{row(pinned, true)}</tfoot>}
    </table>
  );
}

const PODIUM = [
  { ring: "border-brand-amber", text: "text-brand-amber", lift: "sm:-translate-y-4" },
  { ring: "border-text-secondary", text: "text-text-secondary", lift: "" },
  { ring: "border-border-strong", text: "text-text-subtle", lift: "" },
];

/**
 * The top three as cards: first in the middle and raised on wide screens (visual order 2, 1, 3),
 * while the DOM and screen-reader order stays 1, 2, 3.
 */
export function Podium({ rows, scoreLabel, label = "Top three" }: { rows: LeaderboardEntry[]; scoreLabel: string; label?: string }) {
  const top = rows.slice(0, 3);
  if (!top.length) return null;
  return (
    <ol aria-label={label} className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-3 sm:items-end">
      {top.map((e, i) => {
        const p = PODIUM[i]!;
        return (
          <li
            key={e.id}
            className={cx(
              "flex flex-col items-center gap-2 rounded-lg border bg-bg-surface px-4 py-5 text-center",
              e.me ? "border-brand-amber bg-bg-raised" : "border-border-default",
              i === 0 ? "sm:order-2" : i === 1 ? "sm:order-1" : "sm:order-3",
              p.lift,
            )}
          >
            <span className={cx("font-mono text-[11px] tracking-[0.08em] uppercase", p.text)}>
              <span className="sr-only">Place {placeLabel(e.place)}: </span>
              <span aria-hidden>#{placeLabel(e.place)}</span>
            </span>
            <Avatar seed={e.avatarSeed} image={e.avatarImage} size={i === 0 ? 72 : 56} className={cx("border-2", p.ring)} />
            <span className="flex max-w-full items-center gap-2">
              {e.handle ? (
                <Link href={`/u/${e.handle}`} className="truncate font-display text-heading font-semibold underline-offset-4 hover:underline">
                  {e.handle}
                </Link>
              ) : (
                <span className="truncate font-display text-heading font-semibold">you</span>
              )}
              {e.me && <span className="rounded-sm bg-brand-amber px-1.5 font-mono text-[10px] leading-4 tracking-[0.08em] text-text-on-amber uppercase">you</span>}
            </span>
            <span className="flex items-center gap-2">
              {e.rank && <RankChip rank={e.rank} />}
              {e.level !== undefined && <span className="font-mono text-small text-text-secondary">Lv {e.level}</span>}
            </span>
            <span className="font-mono text-[20px] font-semibold tabular-nums">
              {e.score} <span className="text-small font-normal text-text-secondary">{scoreLabel}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Placeholder rows while a board loads. Pulses only when motion is allowed. */
export function LeaderboardSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading the leaderboard" className="space-y-2 py-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-1.5 motion-safe:animate-pulse">
          <span className="h-3 w-6 rounded-sm bg-bg-raised" />
          <span className="size-7 rounded-full bg-bg-raised" />
          <span className="h-3 flex-1 rounded-sm bg-bg-raised" />
          <span className="h-3 w-12 rounded-sm bg-bg-raised" />
        </div>
      ))}
    </div>
  );
}
