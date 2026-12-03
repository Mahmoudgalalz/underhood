"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getBadge, TIER_LABEL } from "@underhood/content/badges";
import { track } from "@/lib/client/analytics";
import { cx } from "../ui/cx";
import { BadgeFrame, TierLabel } from "./BadgeFrame";

const edge: Record<string, string> = {
  field: "border-l-border-strong",
  commendation: "border-l-brand-amber",
  distinction: "border-l-data-cyan",
  legend: "border-l-echo-violet",
  hidden: "border-l-echo-violet",
};

/**
 * The badge-earned moment: a quiet instrument panel, bottom center, one row per badge from an API
 * response's `badges: string[]`. No confetti; the frame carries the tier. Stays until dismissed
 * (badges are rare), links to the badge's share page when the player has a handle.
 *
 *   <BadgeEarned badges={res.badges} handle={me.user.handle} />
 */
export function BadgeEarned({ badges, handle, onClose }: { badges: string[] | null | undefined; handle?: string | null; onClose?: () => void }) {
  const list = (badges ?? []).map((id) => getBadge(id)).filter((b) => !!b);
  const [open, setOpen] = useState(true);
  const tracked = useRef(new Set<string>());
  const key = list.map((b) => b.id).join(",");
  useEffect(() => {
    setOpen(true);
    for (const b of list)
      if (!tracked.current.has(b.id)) {
        tracked.current.add(b.id);
        track("badge_earned", { tier: b.tier, badge: b.id });
      }
  }, [key]); // list is derived from key
  if (!open || !list.length) return null;
  const close = () => {
    setOpen(false);
    onClose?.();
  };
  return (
    <div role="status" aria-live="polite" className="fixed bottom-6 left-1/2 z-[var(--uh-z-toast)] w-[min(440px,calc(100vw-32px))] -translate-x-1/2">
      <div className="rounded-md border border-border-default bg-bg-raised shadow-lg motion-safe:animate-[uh-in_240ms_var(--ease-ui)]">
        <div className="flex items-center justify-between border-b border-border-default px-4 py-2">
          <span className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">{list.length === 1 ? "badge earned" : `${list.length} badges earned`}</span>
          <button className="text-small text-text-subtle hover:text-text-primary" onClick={close} aria-label="Dismiss">
            ×
          </button>
        </div>
        <ul className="divide-y divide-border-default">
          {list.map((b) => (
            <li key={b.id} className={cx("flex items-center gap-4 border-l-[3px] px-4 py-3", edge[b.tier])}>
              <BadgeFrame badge={b} earned size={52} />
              <div className="min-w-0 flex-1">
                <TierLabel kind={b.tier}>{TIER_LABEL[b.tier]}</TierLabel>
                <p className="font-semibold">{b.name}</p>
                <p className="text-small text-text-secondary">{b.description}</p>
              </div>
              {handle && (
                <Link href={`/u/${handle}/badge/${b.id}`} className="shrink-0 text-small text-text-secondary underline-offset-4 hover:text-text-primary hover:underline">
                  Share
                </Link>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
