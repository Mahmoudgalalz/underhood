import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getBadge, TIER_LABEL } from "@underhood/content/badges";
import { getProfile } from "@/lib/profile";
import { getBadgeStats, rarityLine } from "@/lib/badge-stats";
import { badgeShareText, withRef } from "@/lib/share";
import { TIER_COLOR } from "@/lib/badge-art";
import { BadgeFrame, TierLabel } from "@/components/game/BadgeFrame";
import { PageViewed, ShareBar } from "@/components/share/ShareBar";
import { PublicShell } from "@/components/share/PublicShell";
import { RankChip } from "@/components/ui/Game";
import { Avatar } from "@/components/ui/Avatar";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ handle: string; id: string }> };

/** Cached profile (one D1 read per 5 minutes) plus the daily badge counts; nothing else. */
const load = cache(async (handle: string, id: string) => {
  const badge = getBadge(id);
  if (!badge) return null;
  const [p, stats] = await Promise.all([getProfile(handle.toLowerCase()), getBadgeStats()]);
  const earned = p?.badges.find((b) => b.id === id);
  if (!p || !earned) return null;
  return { p, badge, earnedAt: earned.earnedAt, rarity: rarityLine(stats, id) };
});

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { handle, id } = await params;
  const d = await load(handle, id);
  if (!d) return { title: "Not on the map · Underhood" };
  const title = `${d.badge.name} · ${d.p.handle} · Underhood`;
  const description = `${TIER_LABEL[d.badge.tier]}: ${d.badge.description}`;
  const images = [{ url: `/og/badge-${d.badge.id}.png`, width: 1200, height: 630, alt: `${d.badge.name}, a ${TIER_LABEL[d.badge.tier]} badge on Underhood` }];
  return { title, description, openGraph: { title: `${d.p.handle} earned ${d.badge.name} on Underhood`, description, images }, twitter: { card: "summary_large_image", images } };
}

export default async function BadgePage({ params }: Params) {
  const { handle, id } = await params;
  const d = await load(handle, id);
  if (!d) notFound();
  const { p, badge, earnedAt, rarity } = d;
  const path = `/u/${p.handle}/badge/${badge.id}`;
  const date = new Date(earnedAt).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <PublicShell width={720}>
      <PageViewed page="badge" props={{ badge: badge.id }} />
      <section className="flex flex-col items-center gap-6 rounded-lg border border-border-default bg-bg-surface px-6 py-10 text-center">
        <BadgeFrame badge={badge} earned size={160} />
        <div className="space-y-2">
          <TierLabel kind={badge.tier}>{TIER_LABEL[badge.tier]}</TierLabel>
          <h1 className="font-display text-display-sm font-semibold">{badge.name}</h1>
          <p className="mx-auto max-w-[48ch] text-text-secondary">{badge.description}</p>
          {rarity && <p className="font-mono text-small text-text-subtle">{rarity}</p>}
        </div>
        <div className="flex items-center gap-3 text-small text-text-secondary">
          <Link href={`/u/${p.handle}`} className="flex items-center gap-2 font-semibold text-text-primary underline-offset-4 hover:underline">
            <Avatar seed={p.avatarSeed} image={p.avatarImage} size={24} />
            {p.handle}
          </Link>
          <RankChip rank={p.level.rank} />
          <span>Earned {date}</span>
        </div>
      </section>
      <ShareBar
        kind="badge"
        id={badge.id}
        text={badgeShareText(badge, rarity)}
        url={withRef(path)}
        card={{
          art: { type: "badge", kind: badge.tier, glyph: badge.glyph },
          label: TIER_LABEL[badge.tier],
          labelColor: TIER_COLOR[badge.tier],
          title: badge.name,
          body: badge.description,
          handle: p.handle,
          avatarSeed: p.avatarSeed,
          avatarImage: p.avatarImage,
          date: `Earned ${date}`,
          url: withRef(path),
          filename: `underhood-${badge.id}.png`,
        }}
      />
    </PublicShell>
  );
}
