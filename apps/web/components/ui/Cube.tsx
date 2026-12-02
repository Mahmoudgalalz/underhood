import { cx } from "./cx";

/** The icon's cube alone: the loading indicator. Rotates once every 6 s; static under reduced motion. */
export function Cube({ size = 24, pulse = false, className, label = "Loading" }: { size?: number; pulse?: boolean; className?: string; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-50 -50 100 100"
      role="img"
      aria-label={label}
      className={cx("motion-safe:animate-[uh-spin_6s_linear_infinite]", pulse && "motion-safe:animate-[uh-spin_6s_linear_infinite,uh-pulse_1.2s_ease-in-out_infinite]", className)}
    >
      <polygon points="0,-46 40,-23 40,23 0,46 -40,23 -40,-23" className="fill-data-cyan" />
      <polygon points="0,-46 40,-23 0,0 -40,-23" className="fill-data-cyan-light" />
      <polygon points="0,0 40,-23 40,23 0,46" className="fill-data-cyan-dark" />
    </svg>
  );
}
