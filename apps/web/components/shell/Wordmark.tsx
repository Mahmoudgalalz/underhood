import Link from "next/link";
import { Cube } from "../ui/Cube";

/** DESIGN-GAP: design/brand/lockup-horizontal.svg (D0) replaces this text lockup when it lands. */
export function Wordmark({ href = "/", size = 24 }: { href?: string; size?: number }) {
  return (
    <Link href={href} className="flex items-center gap-2 rounded-sm" aria-label="Underhood home">
      <Cube size={size} className="!animate-none" label="" />
      <span className="font-display text-[18px] font-semibold tracking-[-0.01em]">underhood</span>
    </Link>
  );
}
