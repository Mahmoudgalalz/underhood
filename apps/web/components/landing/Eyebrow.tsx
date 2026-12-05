import { cx } from "../ui/cx";

/** The design's eyebrow: mono, uppercase, amber. */
export const Eyebrow = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <p className={cx("font-mono text-[11px] leading-4 font-medium tracking-[0.08em] text-brand-amber uppercase", className)}>{children}</p>
);
