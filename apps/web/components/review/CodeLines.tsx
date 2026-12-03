"use client";
import { Flag, X } from "lucide-react";
import { cx } from "../ui/cx";

/**
 * A short patch shown as a list of lines, each a toggle button: works by touch, mouse, keyboard
 * and screen reader (same pattern as the mission ReviewDiff, minus the old/new columns, since
 * these patches are new code). One line can be selected at a time.
 */
export function CodeLines({
  file,
  code,
  selected,
  onSelect,
  misses = [],
  reveal,
  disabled,
  label,
}: {
  file: string;
  code: string;
  selected: number | null;
  onSelect?: (line: number) => void;
  /** Lines already tried and wrong: shown crossed and no longer selectable. */
  misses?: number[];
  /** After the answer: the flawed lines. */
  reveal?: number[];
  disabled?: boolean;
  label?: string;
}) {
  const lines = code.split("\n");
  return (
    <div role="group" aria-label={label ?? `${file}, ${lines.length} lines. Select the line you would not ship.`} className="overflow-hidden rounded-lg border border-border-default bg-bg-base">
      <div className="border-b border-border-default bg-bg-surface px-4 py-2 font-mono text-small text-text-secondary" aria-hidden>
        {file}
      </div>
      <ol className="overflow-x-auto py-1 font-mono text-[13px] leading-6 sm:text-code">
        {lines.map((text, i) => {
          const n = i + 1;
          const isSel = selected === n;
          const isMiss = misses.includes(n);
          const isFlaw = reveal?.includes(n);
          const body = (
            <>
              <span className="w-6 shrink-0 text-right text-text-muted select-none">{n}</span>
              <span className="w-3 shrink-0 text-status-success select-none" aria-hidden>
                +
              </span>
              <span className={cx("min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] sm:whitespace-pre", isMiss && "text-text-muted line-through decoration-status-incident/60")}>{text || " "}</span>
              {isSel && <Flag size={14} className="ml-auto shrink-0 text-brand-amber" aria-hidden />}
              {isMiss && <X size={14} className="ml-auto shrink-0 text-status-incident" aria-hidden />}
            </>
          );
          const row = cx(
            "flex w-full items-start gap-3 px-3 py-1 text-left sm:min-w-max sm:items-center sm:px-4 sm:py-0",
            "bg-status-success/7",
            isSel && "bg-brand-amber/16 outline outline-1 -outline-offset-1 outline-brand-amber",
            isMiss && "bg-status-incident/8",
            isFlaw && "bg-status-incident/12 outline outline-2 -outline-offset-2 outline-status-incident",
          );
          const name = `Line ${n}: ${text.trim() || "blank"}`;
          if (!onSelect || !text.trim())
            return (
              <li key={n} className={row} aria-label={isFlaw ? `${name}, flawed line` : undefined}>
                {body}
              </li>
            );
          return (
            <li key={n}>
              <button
                type="button"
                disabled={disabled || isMiss}
                aria-pressed={isSel}
                aria-label={`${name}${isSel ? ", selected" : ""}${isMiss ? ", not this one" : ""}${isFlaw ? ", flawed line" : ""}`}
                onClick={() => onSelect(n)}
                className={cx(row, !disabled && !isMiss && "cursor-pointer hover:bg-bg-raised", "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-amber")}
              >
                {body}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
