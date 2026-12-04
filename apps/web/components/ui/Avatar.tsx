import { avatarSpec, type AvatarColor } from "@/lib/avatar";
import { cx } from "./cx";

// Literal class names so Tailwind generates them.
const FILL: Record<AvatarColor, string> = {
  "brand-amber": "fill-brand-amber",
  "echo-violet": "fill-echo-violet",
  "data-cyan": "fill-data-cyan",
  "status-success": "fill-status-success",
  "rank-reviewer": "fill-rank-reviewer",
  "rank-architect": "fill-rank-architect",
  "rank-steward": "fill-rank-steward",
  "data-cyan-light": "fill-data-cyan-light",
};

/**
 * A player's generated avatar. `seed` is `avatarSeed ?? user id` (lib/avatar.ts avatarSeedOf).
 * Decorative by default; pass `label` when it stands alone as the only identification.
 */
export function Avatar({ seed, size = 32, className, label }: { seed: string; size?: number; className?: string; label?: string }) {
  const a = avatarSpec(seed);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 60 60"
      className={cx("shrink-0 rounded-full bg-bg-raised", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <g transform="translate(9 9)">
        {a.cells.map((c, i) => {
          if (!c) return null;
          const x = (i % 5) * 8.4;
          const y = Math.floor(i / 5) * 8.4;
          const cls = FILL[c === 1 ? a.main : a.accent];
          if (a.shape === "round") return <circle key={i} cx={x + 4} cy={y + 4} r={3.8} className={cls} />;
          if (a.shape === "diamond") return <rect key={i} x={x + 1.2} y={y + 1.2} width={5.6} height={5.6} rx={1} className={cls} transform={`rotate(45 ${x + 4} ${y + 4})`} />;
          return <rect key={i} x={x + 0.4} y={y + 0.4} width={7.6} height={7.6} rx={1.6} className={cls} />;
        })}
      </g>
    </svg>
  );
}
