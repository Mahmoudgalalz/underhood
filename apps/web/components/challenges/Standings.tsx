import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { cx } from "@/components/ui/cx";
import { formatMs } from "@/lib/challenges";

export type Standing = { rank: number; userId: string; handle: string; avatarSeed: string; avatarImage?: string | null; score: number; timeMs: number };

/**
 * A challenge's standings: top rows, then the viewer's own row if they're further down. A list
 * (not a table) so it reads well at sidebar width; each row says rank, player, score and time.
 */
export function Standings({ rows, me, max, label = "Standings", empty = "No scores yet. The first run tops the board." }: { rows: Standing[]; me?: Standing | null; max?: number | null; label?: string; empty?: string }) {
  const meOutside = me && !rows.some((r) => r.userId === me.userId);
  return (
    <section aria-label={label} className="rounded-lg border border-border-default bg-bg-surface p-4">
      <h2 className="font-semibold">{label}</h2>
      {rows.length ? (
        <ol className="mt-3 space-y-0.5">
          {rows.map((r) => (
            <Row key={r.userId} r={r} mine={r.userId === me?.userId} max={max} />
          ))}
          {meOutside && (
            <>
              <li aria-hidden className="px-2 text-center text-text-subtle">
                ⋯
              </li>
              <Row r={me} mine max={max} />
            </>
          )}
        </ol>
      ) : (
        <p className="mt-2 text-small text-text-subtle">{empty}</p>
      )}
    </section>
  );
}

function Row({ r, mine, max }: { r: Standing; mine: boolean; max?: number | null }) {
  return (
    <li className={cx("flex items-center gap-3 rounded-md px-2 py-1.5 text-small", mine && "bg-brand-amber/12 outline outline-1 -outline-offset-1 outline-brand-amber/60")}>
      <span className="w-7 shrink-0 text-right font-mono tabular-nums text-text-secondary">{r.rank}</span>
      <Avatar seed={r.avatarSeed} image={r.avatarImage} size={24} />
      <Link href={`/u/${r.handle}`} className="min-w-0 flex-1 truncate hover:underline">
        {r.handle}
        {mine && <span className="text-text-subtle"> (you)</span>}
      </Link>
      <span className="font-mono tabular-nums">
        {r.score}
        {max ? <span className="text-text-subtle">/{max}</span> : null}
      </span>
      <span className="w-14 text-right font-mono tabular-nums text-text-secondary" aria-label={`time ${formatMs(r.timeMs)}`}>
        {formatMs(r.timeMs)}
      </span>
    </li>
  );
}
