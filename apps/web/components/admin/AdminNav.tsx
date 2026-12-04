import Link from "next/link";
import { cx } from "@/components/ui/cx";

const LINKS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/challenges", label: "Weekly challenges" },
];

export function AdminNav({ current }: { current: string }) {
  return (
    <nav aria-label="Admin" className="flex items-center gap-1 border-b border-border-default pb-2 text-small">
      <span className="mr-3 font-mono text-[11px] tracking-[0.08em] text-brand-amber uppercase">Admin</span>
      {LINKS.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={current === l.href ? "page" : undefined}
          className={cx("rounded-md px-3 py-1.5", current === l.href ? "bg-bg-raised text-text-primary" : "text-text-secondary hover:text-text-primary")}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
