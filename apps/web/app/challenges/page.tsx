import type { Metadata } from "next";
import Link from "next/link";
import { KIND_LABEL } from "@/lib/challenges";
import { challengeLists } from "@/lib/challenges-server";
import { AppShell } from "@/components/challenges/AppShell";
import { fmtWhen, kindLine } from "@/components/challenges/ChallengeBrief";
import { Countdown } from "@/components/challenges/Countdown";
import { TrackView } from "@/components/challenges/TrackView";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClass } from "@/components/ui/Button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Weekly challenges · Underhood", description: "One challenge a week: a review set, a mission or a speedrun, with standings." };

const label = "font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase";

export default async function ChallengesPage() {
  const { current, alsoLive, upcoming, past } = await challengeLists();
  return (
    <AppShell>
      <TrackView event="challenge_viewed" props={{ challenge: "list" }} />
      <h1 className="font-display text-display-sm font-semibold">Weekly challenges</h1>
      <p className="mt-2 max-w-[60ch] text-text-secondary">A new one most Mondays: a set of reviews, one mission to score high on, or a mission against the clock. Best run counts.</p>

      {current ? (
        <section aria-labelledby="current-title" className="mt-8 rounded-lg border border-brand-amber/60 bg-bg-raised p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="font-mono text-small text-brand-amber">This week · {KIND_LABEL[current.kind]}</p>
              <h2 id="current-title" className="mt-1 font-display text-heading font-semibold">
                {current.title}
              </h2>
              <p className="mt-1 max-w-[60ch]">{current.summary}</p>
              <p className="mt-2 text-small text-text-secondary">{kindLine(current)}</p>
            </div>
            <div className="text-right">
              <p className="text-small text-text-subtle">Closes in</p>
              <Countdown to={current.endsAt} className="font-mono text-heading tabular-nums" />
            </div>
          </div>
          <Link href={`/challenges/${current.slug}`} className={buttonClass("primary", "md", "mt-5")}>
            Open the challenge
          </Link>
        </section>
      ) : (
        <section className="mt-8 rounded-lg border border-border-default bg-bg-surface p-6">
          <h2 className="font-semibold">No challenge running right now</h2>
          <p className="mt-1 text-small text-text-secondary">
            {upcoming[0] ? `The next one opens ${fmtWhen(upcoming[0].startsAt)}.` : "The next one hasn't been announced yet."} The Daily Diff and the Gauntlet are always open.
          </p>
        </section>
      )}

      {alsoLive.length > 0 && (
        <section aria-label="Also running" className="mt-6">
          <h2 className={label}>Also running</h2>
          <ul className="mt-2 space-y-2">
            {alsoLive.map((c) => (
              <li key={c.slug}>
                <Link href={`/challenges/${c.slug}`} className="hover:underline">
                  {c.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)_320px] items-start gap-10 max-lg:grid-cols-1">
        <section aria-labelledby="past-title">
          <h2 id="past-title" className={label}>
            Past challenges
          </h2>
          {past.length ? (
            <ul className="mt-3 space-y-3">
              {past.map((p) => (
                <li key={p.slug} className="rounded-lg border border-border-default p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Link href={`/challenges/${p.slug}`} className="font-semibold hover:underline">
                      {p.title}
                    </Link>
                    <span className="text-small text-text-subtle">closed {fmtWhen(p.endsAt)}</span>
                  </div>
                  {p.winners.length ? (
                    <ol className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-small" aria-label="Winners">
                      {p.winners.map((w) => (
                        <li key={w.userId} className="flex items-center gap-2">
                          <span className="font-mono text-text-subtle">#{w.rank}</span>
                          <Avatar seed={w.avatarSeed} image={w.avatarImage} size={20} />
                          <Link href={`/u/${w.handle}`} className="hover:underline">
                            {w.handle}
                          </Link>
                          <span className="font-mono tabular-nums text-text-secondary">{w.score}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-2 text-small text-text-subtle">Nobody scored.</p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-small text-text-subtle">None yet.</p>
          )}
        </section>
        <section aria-labelledby="upcoming-title">
          <h2 id="upcoming-title" className={label}>
            Coming up
          </h2>
          {upcoming.length ? (
            <ul className="mt-3 space-y-2">
              {upcoming.map((u) => (
                <li key={u.slug} className="rounded-lg border border-border-default bg-bg-surface p-3">
                  <p className="font-semibold">{u.title}</p>
                  <p className="text-small text-text-subtle">Opens {fmtWhen(u.startsAt)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-small text-text-subtle">Nothing scheduled yet.</p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
