import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Check, ExternalLink, MapPin, Star } from "lucide-react";
import Link from "next/link";
import { badges, TIER_LABEL } from "@underhood/content/badges";
import { rankTitle } from "@underhood/game";
import { getProfile } from "@/lib/profile";
import { getBadgeStats, rarityLine } from "@/lib/badge-stats";
import { RankChip, XPBar } from "@/components/ui/Game";
import { Avatar } from "@/components/ui/Avatar";
import { LicenseBadge } from "@/components/game/LicenseBadge";
import { BadgeFrame, frameKind, TierLabel } from "@/components/game/BadgeFrame";
import { Wordmark } from "@/components/shell/Wordmark";
import { buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { ProfilePostmortems } from "@/components/profile/Postmortems";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params;
  const p = await getProfile(handle.toLowerCase());
  if (!p) return { title: "Not on the map · Underhood" };
  const earned = p.licenses.filter((l) => l.state !== "locked").length;
  const description = `${rankTitle(p.level.rank)} · Level ${p.level.level} · ${earned} license${earned === 1 ? "" : "s"} · ${p.badges.length} badge${p.badges.length === 1 ? "" : "s"} on Underhood.`;
  return { title: `${p.handle} · Underhood`, description, openGraph: { title: `${p.handle} on Underhood`, description, images: [{ url: "/og.png", width: 1200, height: 630 }] } };
}

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const [p, stats] = await Promise.all([getProfile(handle.toLowerCase()), getBadgeStats()]);
  if (!p) notFound();
  const owned = new Map(p.badges.map((b) => [b.id, b.earnedAt]));
  const accuracy = p.reviews.total ? Math.round((p.reviews.correct / p.reviews.total) * 100) : null;
  const done = p.missions.filter((m) => m.status === "passed" || m.status === "mastered").length;
  return (
    <div className="min-h-dvh">
      <header className="flex h-14 items-center justify-between border-b border-border-default px-6">
        <Wordmark />
        <a href="/play/intro" className={buttonClass("primary", "sm")}>
          Play the first mission
        </a>
      </header>
      <main className="mx-auto max-w-[880px] space-y-8 px-6 py-12">
        <section className="flex items-center gap-6">
          <Avatar seed={p.avatarSeed} image={p.avatarImage} size={80} className="border border-border-strong" />
          <div className="min-w-0">
            <h1 className="font-display text-display-sm font-semibold">{p.handle}</h1>
            {p.github && (
              <div className="mt-1 space-y-1">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-text-secondary">
                  {p.github.name && <span className="text-text-primary">{p.github.name}</span>}
                  <a href={`https://github.com/${p.github.login}`} rel="noopener noreferrer me" target="_blank" className="inline-flex items-center gap-1 font-mono underline-offset-4 hover:text-text-primary hover:underline">
                    github.com/{p.github.login} <ExternalLink size={12} aria-hidden />
                  </a>
                  {p.github.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} aria-hidden /> {p.github.location}
                    </span>
                  )}
                  {p.github.blog && (
                    <a href={p.github.blog} rel="noopener noreferrer nofollow ugc" target="_blank" className="max-w-[28ch] truncate underline-offset-4 hover:text-text-primary hover:underline">
                      {p.github.blog.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                    </a>
                  )}
                </p>
                {p.github.bio && <p className="max-w-[60ch] text-small text-text-secondary">{p.github.bio}</p>}
              </div>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <RankChip rank={p.level.rank} />
              <span className="font-mono text-small text-text-primary">Lv {p.level.level}</span>
              <XPBar value={p.level.next ? p.xp - p.level.floor : 1} max={p.level.next ? p.level.next - p.level.floor : 1} width={96} />
              <span className="font-mono text-small text-text-secondary tabular-nums">{p.xp} XP</span>
              <span className="text-small text-text-subtle">on shift since {new Date(p.joined).toLocaleDateString("en", { month: "short", year: "numeric" })}</span>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-3 gap-4" aria-label="Stats">
          <Stat label="Review accuracy" value={accuracy === null ? "–" : `${accuracy}%`} hint={`${p.reviews.correct} of ${p.reviews.total} verdicts right`} />
          <Stat label="Missions repaired" value={`${done}`} hint={`of ${p.missions.length} in the city`} />
          <Stat label="Licenses" value={`${p.licenses.filter((l) => l.state !== "locked").length}`} hint={`of ${p.licenses.length}`} />
        </section>

        <section className="rounded-lg border border-border-default bg-bg-surface p-6">
          <h2 className="mb-4 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">licenses</h2>
          <ul className="grid grid-cols-3 gap-4">
            {p.licenses.map((l) => (
              <li key={l.id} className="flex items-center gap-3">
                <LicenseBadge state={l.state} label={l.name} size={48} />
                <div>
                  {l.state === "locked" ? (
                    <p className="font-semibold text-text-subtle">{l.name}</p>
                  ) : (
                    <Link href={`/u/${p.handle}/license/${l.id}`} className="font-semibold underline-offset-4 hover:underline">
                      {l.name}
                    </Link>
                  )}
                  <p className="text-small text-text-secondary">{l.state === "locked" ? "Not yet proven" : l.state === "delegated" ? "Delegated to Echo" : "Earned"}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {p.certificates.length > 0 && (
          <section className="rounded-lg border border-border-default bg-bg-surface p-6">
            <h2 className="mb-4 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">certificates</h2>
            <ul className="divide-y divide-border-default">
              {p.certificates.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2.5">
                  <span className={cx(c.revoked && "text-text-subtle line-through")}>Underhood Certified: {c.districtName}</span>
                  <Link href={`/verify/${c.id}`} className="font-mono text-small text-text-secondary underline-offset-4 hover:text-text-primary hover:underline">
                    {c.revoked ? "Revoked" : c.id}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-lg border border-border-default bg-bg-surface p-6" aria-labelledby="badges-h">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 id="badges-h" className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">
              badges
            </h2>
            <span className="text-small text-text-secondary tabular-nums">
              {p.badges.length} of {badges.length}
            </span>
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
            {badges.map((b) => {
              const earnedAt = owned.get(b.id);
              const kind = frameKind(b, !!earnedAt);
              const secret = kind === "unknown";
              const rarity = secret ? null : rarityLine(stats, b.id);
              const body = (
                <>
                  <BadgeFrame badge={b} earned={!!earnedAt} size={52} />
                  <div className="min-w-0">
                    <TierLabel kind={kind}>{secret ? "Hidden" : TIER_LABEL[b.tier]}</TierLabel>
                    <p className={cx("font-semibold leading-tight", !earnedAt && "text-text-subtle")}>{secret ? "???" : b.name}</p>
                    <p className="text-small text-text-secondary">{secret ? "Earned by doing something unusual." : b.description}</p>
                    {rarity && <p className="mt-0.5 font-mono text-[11px] text-text-subtle">{rarity}</p>}
                  </div>
                </>
              );
              return (
                <li key={b.id}>
                  {earnedAt ? (
                    <Link href={`/u/${p.handle}/badge/${b.id}`} className="flex items-start gap-3 rounded-md hover:bg-bg-raised">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-start gap-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-lg border border-border-default bg-bg-surface p-6">
          <h2 className="mb-4 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">the loop</h2>
          <ol className="divide-y divide-border-default">
            {p.missions.map((m) => (
              <li key={m.id} className="flex items-center justify-between py-2.5">
                <span className={cx(!m.status && "text-text-subtle")}>{m.title}</span>
                <span className="flex items-center gap-2 text-small">
                  {m.postmortem && <span className="rounded-sm border border-data-cyan px-1.5 font-mono text-[11px] text-data-cyan uppercase">postmortem</span>}
                  {m.status === "mastered" ? (
                    <span className="flex items-center gap-1 text-brand-amber">
                      <Star size={14} fill="currentColor" /> Mastered
                    </span>
                  ) : m.status === "passed" ? (
                    <span className="flex items-center gap-1 text-status-success">
                      <Check size={14} /> Passed
                    </span>
                  ) : (
                    <span className="text-text-subtle">{m.status === "failed" ? "Attempted" : "Not yet"}</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <ProfilePostmortems handle={p.handle} />
      </main>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-lg border border-border-default bg-bg-surface p-5">
      <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">{label}</p>
      <p className="mt-1 font-display text-display-sm font-semibold tabular-nums">{value}</p>
      <p className="text-small text-text-secondary">{hint}</p>
    </div>
  );
}
