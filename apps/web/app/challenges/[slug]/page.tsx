import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CATEGORY_LABEL } from "@underhood/game";
import { formatMs, POINTS_PER_ITEM, REVIEW_GRACE_MS } from "@/lib/challenges";
import { challengeBySlug, configOf, publicChallenge, revealedReviewItems, reviewItems, standings } from "@/lib/challenges-server";
import { pageUser } from "@/lib/admin";
import { AppShell } from "@/components/challenges/AppShell";
import { ChallengeBrief, fmtWhen } from "@/components/challenges/ChallengeBrief";
import { Countdown } from "@/components/challenges/Countdown";
import { Standings } from "@/components/challenges/Standings";
import { TrackView } from "@/components/challenges/TrackView";
import { CodeLines } from "@/components/review/CodeLines";
import { buttonClass } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = await challengeBySlug((await params).slug, { published: true });
  return c ? { title: `${c.title} · Weekly challenge · Underhood`, description: c.summary } : { title: "Weekly challenge · Underhood" };
}

export default async function ChallengePage({ params }: { params: Promise<{ slug: string }> }) {
  const row = await challengeBySlug((await params).slug, { published: true });
  if (!row) notFound();
  const c = publicChallenge(row);
  const cfg = configOf(row);
  const user = await pageUser();
  const board = c.phase === "upcoming" ? null : await standings(row.id, user?.id ?? null);
  const max = cfg?.kind === "review" ? cfg.config.count * POINTS_PER_ITEM : null;
  const entry = board?.entry ?? null;
  const scored = entry && entry.timeMs !== null;
  const attemptsLeft = cfg?.kind === "review" ? Math.max(0, cfg.config.maxAttempts - (entry?.attempts ?? 0)) : null;
  const run = (entry?.details as { run?: { startedAt: number } | null } | null)?.run;
  const runOpen = !!(run && cfg?.kind === "review" && Date.now() - run.startedAt <= cfg.config.timeLimitSec * 1000 + REVIEW_GRACE_MS);

  if (c.phase === "upcoming")
    return (
      <AppShell>
        <TrackView event="challenge_viewed" props={{ challenge: c.slug, kind: c.kind, phase: c.phase }} />
        <p className="font-mono text-small text-brand-amber">Weekly challenge · coming up</p>
        <h1 className="mt-2 font-display text-display-sm font-semibold">{c.title}</h1>
        <p className="mt-3 text-text-secondary">Opens {fmtWhen(c.startsAt)}.</p>
        <p className="mt-1">
          <Countdown to={c.startsAt} prefix="In " endedText="Open now. Reload the page." className="font-mono tabular-nums" />
        </p>
        <Link href="/challenges" className={buttonClass("secondary", "md", "mt-6")}>
          All challenges
        </Link>
      </AppShell>
    );

  const play =
    c.kind === "review" ? (
      <Link href={`/challenges/${c.slug}/play`} className={buttonClass("primary", "lg", "w-full")}>
        {runOpen ? "Resume your run" : scored ? "Run it again" : "Start the review set"}
      </Link>
    ) : (
      <Link href={`/mission/${c.missionId}`} className={buttonClass("primary", "lg", "w-full")}>
        {scored ? "Play the mission again" : "Play the mission"}
      </Link>
    );

  return (
    <AppShell>
      <TrackView event="challenge_viewed" props={{ challenge: c.slug, kind: c.kind, phase: c.phase }} />
      <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-10 max-lg:grid-cols-1">
        <div className="min-w-0 space-y-8">
          <ChallengeBrief c={c} headingId="challenge-title" />
          {c.phase === "ended" && cfg?.kind === "review" && <Reveal items={revealedReviewItems(reviewItems(cfg.config))} />}
          {c.kind !== "review" && c.phase === "live" && (
            <p className="max-w-[68ch] text-small text-text-subtle">
              {c.kind === "speedrun"
                ? `Runs you start and finish this week count if you pass. Score: your mission total plus up to 100 for speed (50 at the ${c.parMinutes}-minute par). Time is from starting the mission to finishing it.`
                : "Runs you start and finish this week count. Your best total stands; time breaks ties."}
            </p>
          )}
        </div>
        <aside className="space-y-4">
          <section aria-label="Your run" className="space-y-3 rounded-lg border border-border-default bg-bg-raised p-4">
            {c.phase === "live" ? (
              <>
                <p className="flex items-baseline justify-between text-small">
                  <span className="text-text-secondary">Time left</span>
                  <Countdown to={c.endsAt} className="font-mono text-heading tabular-nums" />
                </p>
                <p className="flex items-baseline justify-between text-small">
                  <span className="text-text-secondary">Your best</span>
                  <span className="font-mono tabular-nums">
                    {scored ? (
                      <>
                        {entry!.score}
                        {max ? `/${max}` : ""} · {formatMs(entry!.timeMs!)}
                      </>
                    ) : (
                      "no score yet"
                    )}
                  </span>
                </p>
                {attemptsLeft !== null && (
                  <p className="flex items-baseline justify-between text-small">
                    <span className="text-text-secondary">Runs left</span>
                    <span className="font-mono tabular-nums">{attemptsLeft}</span>
                  </p>
                )}
                {!user ? (
                  <Link href={`/signin?next=/challenges/${c.slug}`} className={buttonClass("primary", "lg", "w-full")}>
                    Sign in to play
                  </Link>
                ) : attemptsLeft === 0 && !runOpen ? (
                  <p className="text-small text-text-subtle">You&apos;ve used every run. Your best one stands until the challenge closes.</p>
                ) : (
                  play
                )}
              </>
            ) : (
              <p className="text-small">
                Closed {fmtWhen(c.endsAt)}.{" "}
                {scored ? (
                  <>
                    You finished #{board?.me?.rank ?? "?"} with {entry!.score}
                    {max ? `/${max}` : ""}.
                  </>
                ) : (
                  "You didn't take part."
                )}
              </p>
            )}
          </section>
          <Standings rows={board?.top ?? []} me={board?.me} max={max} label={c.phase === "ended" ? "Final standings" : "Standings"} />
          <p className="text-small text-text-subtle">
            {board?.entries ?? 0} {board?.entries === 1 ? "player" : "players"} scored. Taking part is worth 25 XP, once.
          </p>
        </aside>
      </div>
    </AppShell>
  );
}

function Reveal({ items }: { items: ReturnType<typeof revealedReviewItems> }) {
  return (
    <section aria-labelledby="answers-title">
      <h2 id="answers-title" className="font-display text-heading font-semibold">
        The answers
      </h2>
      <ol className="mt-3 space-y-3">
        {items.map((it, i) => (
          <li key={i} className="rounded-lg border border-border-default p-4">
            <p className="text-small font-semibold">
              {i + 1}. {it.file}: {it.flawed ? "flawed" : "clean"}
            </p>
            {it.flawed && it.category && (
              <p className="mt-1 text-small text-text-secondary">
                <span className="font-mono text-status-incident">
                  {CATEGORY_LABEL[it.category]} · line{it.lines.length > 1 ? "s" : ""} {it.lines.join(", ")}
                </span>{" "}
                {it.why}
              </p>
            )}
            <details className="mt-2">
              <summary className="cursor-pointer text-small text-text-subtle">Show the code</summary>
              <div className="mt-2">
                <CodeLines file={it.file} code={it.code} selected={null} reveal={it.lines} />
              </div>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}
