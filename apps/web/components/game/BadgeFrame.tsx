import type { CSSProperties } from "react";
import type { Badge } from "@underhood/content/badges";
import { FRAMES, GLYPHS, HEX, HEX_OUTER, type FrameKind } from "@/lib/badge-art";
import { cx } from "../ui/cx";

const v = (name: string) => `var(--uh-color-${name})`;

/** Which frame a badge gets for this viewer: its tier once earned, otherwise locked or "???". */
export function frameKind(badge: Pick<Badge, "tier" | "hidden">, earned: boolean): FrameKind {
  if (earned) return badge.tier;
  return badge.hidden ? "unknown" : "locked";
}

/**
 * Badge on the license hexagon. Tier shows in the frame: steel outline (Field), amber
 * (Commendation), cyan glow (Distinction), a slowly turning violet ring (Legend, still under
 * reduced motion), dashed violet (Hidden, once earned), "???" for hidden badges not yet earned.
 */
export function BadgeFrame({ badge, earned, size = 56, className }: { badge: Pick<Badge, "tier" | "hidden" | "glyph" | "name">; earned: boolean; size?: number; className?: string }) {
  const kind = frameKind(badge, earned);
  const f = FRAMES[kind];
  const glyph = kind === "unknown" ? "unknown" : badge.glyph;
  const label = kind === "unknown" ? "Hidden badge, not yet earned" : `${badge.name}${earned ? "" : ", not yet earned"}`;
  const glow: CSSProperties | undefined = f.glow ? { filter: `drop-shadow(0 0 ${Math.max(3, size / 16)}px ${v(f.glow)})` } : undefined;
  return (
    <svg width={size} height={size} viewBox="-52 -52 104 104" role="img" aria-label={label} className={cx("shrink-0 overflow-visible", !earned && "opacity-70", className)}>
      {f.ring && (
        <polygon
          points={HEX_OUTER}
          fill="none"
          style={{ stroke: v(f.ring), transformOrigin: "0 0", transformBox: "view-box" }}
          strokeWidth={2.5}
          strokeDasharray="3 5"
          className="motion-safe:animate-[uh-spin_40s_linear_infinite]"
        />
      )}
      <polygon points={HEX} style={{ fill: v(f.fill), stroke: v(f.stroke), ...glow }} strokeWidth={f.strokeWidth} strokeDasharray={f.dashed ? "8 6" : undefined} />
      <path d={GLYPHS[glyph]} fill="none" style={{ stroke: v(f.glyph) }} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const tierText: Record<FrameKind, string> = {
  field: "text-text-secondary",
  commendation: "text-brand-amber",
  distinction: "text-data-cyan",
  legend: "text-echo-violet",
  hidden: "text-echo-violet",
  locked: "text-text-subtle",
  unknown: "text-text-subtle",
};
/** Mono uppercase tier label in the tier's color. */
export function TierLabel({ kind, children }: { kind: FrameKind; children: React.ReactNode }) {
  return <span className={cx("font-mono text-[11px] tracking-[0.08em] uppercase", tierText[kind])}>{children}</span>;
}
