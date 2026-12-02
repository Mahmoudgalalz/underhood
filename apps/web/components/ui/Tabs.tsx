"use client";
import { useRef, type ReactNode } from "react";
import { cx } from "./cx";

/** WAI-ARIA tabs: arrow keys move between tabs, Home/End jump. */
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: ReactNode; badge?: ReactNode; disabled?: boolean }[]; value: T; onChange: (v: T) => void; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = tabs.map((t, i) => (t.disabled ? -1 : i)).filter((i) => i >= 0);
  const move = (from: number, dir: 1 | -1 | "home" | "end") => {
    const pos = enabled.indexOf(from);
    const next = dir === "home" ? enabled[0] : dir === "end" ? enabled.at(-1) : enabled[(pos + dir + enabled.length) % enabled.length];
    if (next === undefined) return;
    onChange(tabs[next]!.id);
    refs.current[next]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 border-b border-border-default px-3">
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          role="tab"
          id={`tab-${t.id}`}
          aria-controls={`panel-${t.id}`}
          aria-selected={value === t.id}
          tabIndex={value === t.id ? 0 : -1}
          disabled={t.disabled}
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") move(i, 1);
            else if (e.key === "ArrowLeft") move(i, -1);
            else if (e.key === "Home") move(i, "home");
            else if (e.key === "End") move(i, "end");
            else return;
            e.preventDefault();
          }}
          className={cx(
            "relative -mb-px flex h-11 items-center gap-2 border-b-2 px-3 text-small font-medium transition-colors duration-[var(--uh-duration-fast)]",
            value === t.id ? "border-brand-amber text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary",
            t.disabled && "opacity-40",
          )}
        >
          {t.label}
          {t.badge}
        </button>
      ))}
    </div>
  );
}
