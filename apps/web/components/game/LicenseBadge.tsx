import { cx } from "../ui/cx";

/** Hexagon badge: locked (muted outline), earned (amber fill), delegated (amber fill + violet ring). */
export function LicenseBadge({ state, size = 40, label }: { state: "locked" | "earned" | "delegated"; size?: number; label: string }) {
  const hex = "0,-44 38,-22 38,22 0,44 -38,22 -38,-22";
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" role="img" aria-label={`${label}: ${state}`}>
      {state === "delegated" && <polygon points="0,-50 43,-25 43,25 0,50 -43,25 -43,-25" className="fill-none stroke-echo-violet" strokeWidth={4} />}
      <polygon points={hex} className={cx(state === "locked" ? "fill-none stroke-text-muted" : "fill-brand-amber stroke-brand-amber")} strokeWidth={3} />
      <path d="M-14 0 L-4 10 L16 -10" className={cx("fill-none", state === "locked" ? "stroke-text-muted" : "stroke-text-on-amber")} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Small glyph for the top bar's license count. */
export function LicenseGlyph() {
  return (
    <svg width={14} height={14} viewBox="-50 -50 100 100" aria-hidden>
      <polygon points="0,-44 38,-22 38,22 0,44 -38,22 -38,-22" className="fill-brand-amber" />
    </svg>
  );
}
