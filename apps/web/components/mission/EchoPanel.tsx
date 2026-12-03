"use client";
import { useEffect, useRef, useState } from "react";
import { Lightbulb, MessageSquare, SendHorizontal } from "lucide-react";
import { ENERGY } from "@underhood/game";
import { prefersReducedMotion } from "@/lib/client/me";
import { Button } from "../ui/Button";
import { EchoCore } from "../ui/Echo";
import { cx } from "../ui/cx";

export type EchoLine = { who: "echo" | "you"; text: string };
export type EchoStatus = "live" | "offline" | "unknown";

/** Reveals `text` a few characters at a time. `speed` is the player's Echo speed setting (0.5–3). */
export function useTyped(text: string, active: boolean, speed = 1) {
  const [n, setN] = useState(active ? 0 : text.length);
  useEffect(() => {
    if (!active || prefersReducedMotion()) return setN(text.length);
    setN(0);
    const step = Math.max(1, Math.round(2 * speed));
    const id = window.setInterval(() => {
      setN((x) => {
        if (x + step >= text.length) window.clearInterval(id);
        return Math.min(text.length, x + step);
      });
    }, 18);
    return () => window.clearInterval(id);
  }, [text, active, speed]);
  return { shown: text.slice(0, n), done: n >= text.length };
}

function EchoBubble({ text, typing, speed, thinking, onTyped }: { text: string; typing: boolean; speed: number; thinking?: boolean; onTyped?: () => void }) {
  const { shown, done } = useTyped(text, typing, speed);
  useEffect(() => {
    if (typing && done) onTyped?.();
  }, [typing, done, onTyped]);
  return (
    <div className="flex gap-3 rounded-lg border border-echo-violet/60 bg-bg-surface p-3 motion-safe:animate-[uh-in_200ms_var(--ease-ui)]">
      <EchoCore state={thinking ? "thinking" : done ? "confident" : "thinking"} size={22} />
      <p className="font-mono text-code whitespace-pre-wrap text-text-primary">
        {shown}
        {!done && <span className="ml-0.5 inline-block h-3.5 w-1.5 translate-y-0.5 bg-echo-violet motion-safe:animate-[uh-dot_0.8s_steps(1)_infinite]" aria-hidden />}
      </p>
    </div>
  );
}

/** Three dots while Echo writes an answer. */
function Thinking() {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-echo-violet/40 bg-bg-surface p-3" role="status" aria-label="Echo is thinking">
      <EchoCore state="thinking" size={22} />
      <span className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-1.5 rounded-full bg-echo-violet motion-safe:animate-[uh-dot_1s_ease-in-out_infinite]" style={{ animationDelay: `${i * 160}ms` }} />
        ))}
      </span>
    </div>
  );
}

/** What a player might want to ask Echo at this point in the mission. */
export function suggestionsFor(phase: string, flaggedLine?: number): string[] {
  if (phase === "brief") return ["what should my brief cover?", "what's the tricky part here?", "how will you test it?"];
  if (phase === "generate") return [];
  if (phase === "verify") return ["where did you read that?", "are you sure about the docs?"];
  if (phase === "review")
    return [
      ...(flaggedLine ? [`why did you write line ${flaggedLine}?`] : []),
      "what does this patch change?",
      "what happens if a request fails?",
      "are you sure about the order?",
    ];
  if (phase === "deploy") return ["what will the tests check?", "what did you assume?"];
  return [];
}

/**
 * The Echo tab: a chat, not a log. Free-form questions cost energy (like "why"), suggestion chips
 * give the player something to ask, and the status chip says whether Echo is the live model or
 * answering from canned lines.
 */
export function EchoPanel({
  log,
  phase,
  status,
  offline,
  pending,
  energy,
  hintCount,
  flaggedLine,
  speed,
  onAsk,
  onHint,
}: {
  log: EchoLine[];
  phase: string;
  status: EchoStatus;
  offline: boolean;
  pending: boolean;
  energy: number;
  hintCount: number;
  flaggedLine?: number;
  speed: number;
  onAsk: (q: string) => void;
  onHint: () => void;
}) {
  const [q, setQ] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  // Only messages that arrive while the panel is open type out; history renders at once.
  const seen = useRef(log.length);
  const [typingIdx, setTypingIdx] = useState<number | null>(null);
  useEffect(() => {
    if (log.length > seen.current && log[log.length - 1]?.who === "echo") setTypingIdx(log.length - 1);
    seen.current = log.length;
  }, [log]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [log.length, pending]);

  const canAsk = !offline && !pending && phase !== "generate" && energy >= ENERGY.why;
  const send = (text: string) => {
    const t = text.trim();
    if (!t || !canAsk) return;
    onAsk(t);
    setQ("");
  };
  const chips = offline ? [] : suggestionsFor(phase, flaggedLine);
  const showHint = !offline && hintCount > 0 && (phase === "review" || phase === "deploy");

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border-default px-4 py-2">
        <EchoCore state={offline ? "offline" : pending ? "thinking" : "idle"} size={18} />
        <span className="text-small font-semibold">Echo</span>
        <span
          className={cx(
            "rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-[0.08em] uppercase",
            offline ? "border-border-default text-text-muted" : status === "live" ? "border-status-success text-status-success" : "border-status-warning text-status-warning",
          )}
          title={
            offline
              ? "Echo is offline for this part of the mission."
              : status === "live"
                ? "Echo is answering with the live model."
                : "No AI key on this server: Echo answers from canned lines and briefs are graded by keywords."
          }
        >
          {offline ? "offline" : status === "live" ? "live" : status === "offline" ? "canned" : "…"}
        </span>
        <span className="flex-1" />
        <span className="text-small text-text-subtle">Asking costs {ENERGY.why}</span>
      </div>

      <ol ref={listRef} className="flex-1 space-y-3 overflow-auto p-4" aria-live="polite">
        {log.length === 0 && !pending && (
          <li className="flex flex-col items-center gap-2 py-10 text-center text-small text-text-subtle">
            <MessageSquare size={20} />
            {offline ? "Echo is offline. You're on your own." : "Ask Echo anything about the code. It's confident. That's not the same as right."}
          </li>
        )}
        {log.map((l, i) =>
          l.who === "echo" ? (
            <li key={i}>
              <EchoBubble text={l.text} typing={i === typingIdx} speed={speed} onTyped={i === typingIdx ? () => setTypingIdx(null) : undefined} />
            </li>
          ) : (
            <li key={i} className="ml-auto w-fit max-w-[80%] rounded-lg bg-bg-raised px-3 py-2 text-small motion-safe:animate-[uh-in_150ms_var(--ease-ui)]">
              {l.text}
            </li>
          ),
        )}
        {pending && (
          <li>
            <Thinking />
          </li>
        )}
      </ol>

      {!offline && (
        <div className="space-y-2 border-t border-border-default bg-bg-surface p-3">
          {(chips.length > 0 || showHint) && (
            <div className="flex flex-wrap gap-1.5">
              {chips.map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={!canAsk}
                  onClick={() => send(c)}
                  className="rounded-full border border-border-default px-2.5 py-1 font-mono text-[12px] text-text-secondary transition-colors hover:border-echo-violet hover:text-text-primary disabled:opacity-50"
                >
                  {c}
                </button>
              ))}
              {showHint && (
                <button
                  type="button"
                  disabled={pending || energy < ENERGY.hint}
                  onClick={onHint}
                  className="inline-flex items-center gap-1 rounded-full border border-brand-amber/60 px-2.5 py-1 text-[12px] text-brand-amber transition-colors hover:bg-brand-amber/10 disabled:opacity-50"
                >
                  <Lightbulb size={12} /> Hint · {ENERGY.hint}
                </button>
              )}
            </div>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(q);
            }}
          >
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              maxLength={300}
              disabled={phase === "generate"}
              placeholder={phase === "generate" ? "Echo is writing…" : energy < ENERGY.why ? "Out of energy" : "Ask Echo about the code…"}
              aria-label="Ask Echo"
              className="h-9 min-w-0 flex-1 rounded-md border border-border-default bg-bg-base px-3 text-small placeholder:text-text-muted focus:border-echo-violet focus:outline-none disabled:opacity-60"
            />
            <Button type="submit" variant="echo" size="sm" disabled={!canAsk || !q.trim()} aria-label={`Ask Echo, costs ${ENERGY.why} energy`}>
              <SendHorizontal size={14} /> {ENERGY.why}
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}

/** A one-line strip under the other tabs: Echo's latest word and a way into the chat. */
export function EchoDock({ last, unread, offline, onOpen }: { last?: string; unread: boolean; offline: boolean; onOpen: () => void }) {
  if (!last) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 border-t border-border-default bg-bg-surface px-4 py-2 text-left hover:bg-bg-raised"
      aria-label="Open the Echo chat"
    >
      <EchoCore state={offline ? "offline" : "idle"} size={18} />
      <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-text-secondary">{last}</span>
      {unread && <span className="size-2 rounded-full bg-echo-violet" aria-label="new message" />}
      <span className="text-small text-echo-violet">{offline ? "Log" : "Ask"}</span>
    </button>
  );
}
