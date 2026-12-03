"use client";
import { useMemo } from "react";
import { Flag } from "lucide-react";
import { diffLines } from "@underhood/game";
import { cx } from "../ui/cx";

export type FlaggedLine = { file: string; line: number };

/**
 * The review gate's diff: Echo's patch against the starter. Every line of the patched file is a
 * button, so flagging works by mouse and keyboard. No correctness feedback here, by design.
 * `reveal` (after completion) marks the lines where the flaws were.
 */
export function ReviewDiff({
  before,
  after,
  file,
  flagged,
  onToggle,
  reveal,
  disabled,
  typed,
}: {
  before: string;
  after: string;
  file: string;
  flagged: FlaggedLine[];
  onToggle?: (l: FlaggedLine) => void;
  reveal?: number[];
  disabled?: boolean;
  /** While Echo is "writing": show only the first `typed` rows, with a cursor after them. */
  typed?: number;
}) {
  const all = useMemo(() => diffLines(before, after), [before, after]);
  const lines = typed === undefined ? all : all.slice(0, typed);
  return (
    <div className="font-mono text-code" role="group" aria-label={`Diff of ${file}. Select a line to flag it.`}>
      <div className="sticky top-0 z-[1] border-b border-border-default bg-bg-surface px-4 py-2 text-small text-text-secondary">{file}</div>
      {lines.map((l, i) => {
        const isFlagged = l.newNo !== undefined && flagged.some((f) => f.file === file && f.line === l.newNo);
        const isFlaw = l.newNo !== undefined && reveal?.includes(l.newNo);
        const sign = l.kind === "add" ? "+" : l.kind === "del" ? "-" : " ";
        const body = (
          <>
            <span className="w-8 shrink-0 text-right text-text-muted select-none">{l.oldNo ?? ""}</span>
            <span className="w-8 shrink-0 text-right text-text-muted select-none">{l.newNo ?? ""}</span>
            <span className={cx("w-4 shrink-0 select-none", l.kind === "add" ? "text-status-success" : l.kind === "del" ? "text-status-incident" : "text-text-muted")}>{sign}</span>
            <span className="whitespace-pre">{l.text || " "}</span>
            {isFlagged && <Flag size={14} className="ml-auto shrink-0 text-brand-amber" aria-hidden />}
          </>
        );
        const rowClass = cx(
          "flex w-full items-center gap-3 px-4 text-left",
          l.kind === "add" && "bg-status-success/7",
          l.kind === "del" && "bg-status-incident/7 text-text-secondary line-through decoration-status-incident/40",
          isFlagged && "bg-brand-amber/16 outline outline-1 -outline-offset-1 outline-brand-amber",
          isFlaw && "outline outline-2 -outline-offset-2 outline-status-incident",
        );
        if (l.newNo === undefined || !onToggle)
          return (
            <div key={i} className={rowClass}>
              {body}
            </div>
          );
        return (
          <button
            key={i}
            type="button"
            disabled={disabled}
            aria-pressed={isFlagged}
            aria-label={`Line ${l.newNo}${l.kind === "add" ? ", added" : ""}: ${l.text.trim() || "blank"}${isFlagged ? ", flagged" : ""}`}
            onClick={() => onToggle({ file, line: l.newNo! })}
            className={cx(rowClass, "cursor-pointer hover:bg-bg-raised focus-visible:outline-2 focus-visible:outline-brand-amber")}
          >
            {body}
          </button>
        );
      })}
      {typed !== undefined && typed < all.length && (
        <div className="flex items-center gap-3 px-4" aria-hidden>
          <span className="w-8" />
          <span className="w-8" />
          <span className="w-4" />
          <span className="h-4 w-2 bg-echo-violet motion-safe:animate-[uh-pulse_0.8s_ease-in-out_infinite]" />
        </div>
      )}
    </div>
  );
}
