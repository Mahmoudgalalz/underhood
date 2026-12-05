"use client";
import { useState } from "react";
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

type Props = { seed: string; image?: string | null; size?: number; className?: string; label?: string };

/**
 * A player's picture: their GitHub photo when `image` is set (lib/avatar.ts avatarImageOf), else
 * the generated avatar from `seed` (`avatarSeed ?? user id`). A photo that fails to load falls
 * back to the generated one. Decorative by default; pass `label` when it stands alone as the only
 * identification.
 */
export function Avatar({ image, ...p }: Props) {
  const [broken, setBroken] = useState(false);
  if (!image || broken) return <Generated {...p} />;
  return (
    // A plain <img>: GitHub already serves sized avatars, and next/image would route through the Worker.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`${image}${image.includes("?") ? "&" : "?"}s=${Math.min(460, p.size ? p.size * 2 : 64)}`}
      width={p.size ?? 32}
      height={p.size ?? 32}
      alt={p.label ?? ""}
      aria-hidden={p.label ? undefined : true}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={cx("shrink-0 rounded-full bg-bg-raised object-cover", p.className)}
    />
  );
}

function Generated({ seed, size = 32, className, label }: Omit<Props, "image">) {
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
