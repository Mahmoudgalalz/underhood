"use client";
/**
 * The landing page is a warm-up shift: four objectives worth 100 XP, earned by doing the real
 * work (find the flaw, predict the event loop, walk the phases, scout a district). Reaching 100
 * makes the visitor Builder for this page only. Saved in localStorage; nothing goes to the server.
 */
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { track } from "@/lib/client/analytics";
import { buttonClass } from "../ui/Button";
import { RankChip, XPBar } from "../ui/Game";
import { cx } from "../ui/cx";

export type ObjectiveId = "bug" | "order" | "phases" | "scout";
export const OBJECTIVES: { id: ObjectiveId; label: string; xp: number; href: string }[] = [
  { id: "bug", label: "Find the flaw in Echo's patch", xp: 40, href: "#bug" },
  { id: "order", label: "Predict the event loop", xp: 30, href: "#order" },
  { id: "phases", label: "Walk all five phases", xp: 20, href: "#how" },
  { id: "scout", label: "Scout a district", xp: 10, href: "#city" },
];
export const RANK_XP = 100;
const KEY = "uh-landing";

type Saved = { done: Partial<Record<ObjectiveId, true>>; xp: number; ranked: boolean };
type Shift = Saved & { award: (id: ObjectiveId) => void; gain: { xp: number; key: number } | null; toast: boolean; closeToast: () => void };

const Ctx = createContext<Shift | null>(null);
export const useShift = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error("useShift outside ShiftProvider");
  return s;
};

export function ShiftProvider({ children }: { children: React.ReactNode }) {
  const [saved, setSaved] = useState<Saved>({ done: {}, xp: 0, ranked: false });
  const [gain, setGain] = useState<Shift["gain"]>(null);
  const [toast, setToast] = useState(false);
  const ref = useRef(saved);
  ref.current = saved;

  // Read after hydration so the static HTML always matches the first client render.
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
      if (s && typeof s.xp === "number" && s.done && typeof s.done === "object") setSaved({ done: s.done, xp: Math.min(RANK_XP, s.xp), ranked: !!s.ranked });
    } catch {}
  }, []);

  const award = useCallback((id: ObjectiveId) => {
    const cur = ref.current;
    if (cur.done[id]) return;
    const o = OBJECTIVES.find((x) => x.id === id)!;
    const xp = Math.min(RANK_XP, cur.xp + o.xp);
    const rankUp = xp >= RANK_XP && !cur.ranked;
    const next: Saved = { done: { ...cur.done, [id]: true }, xp, ranked: cur.ranked || rankUp };
    ref.current = next;
    setSaved(next);
    setGain({ xp: o.xp, key: Date.now() });
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
    track("landing_objective_completed", { objective: id, xp: o.xp, total: xp });
    if (rankUp) setTimeout(() => setToast(true), 700);
  }, []);

  return <Ctx.Provider value={{ ...saved, award, gain, toast, closeToast: () => setToast(false) }}>{children}</Ctx.Provider>;
}

/** Nav instruments: rank, XP bar and a floating "+40 XP" on each gain. */
export function ShiftHud() {
  const { xp, gain } = useShift();
  const [float, setFloat] = useState<Shift["gain"]>(null);
  useEffect(() => {
    if (!gain) return;
    setFloat(gain);
    const t = setTimeout(() => setFloat(null), 1300);
    return () => clearTimeout(t);
  }, [gain]);
  return (
    <div className="flex items-center gap-3" aria-label="Your shift on this page">
      <RankChip rank={xp >= RANK_XP ? "builder" : "intern"} />
      <div className="relative max-sm:hidden">
        <XPBar value={xp} max={RANK_XP} />
        {float && (
          <span
            key={float.key}
            aria-hidden
            className="pointer-events-none absolute -right-1.5 bottom-2.5 font-mono text-small whitespace-nowrap text-brand-amber motion-safe:animate-[uh-xp-float_1.2s_var(--ease-ui)_forwards]"
          >
            +{float.xp} XP
          </span>
        )}
      </div>
      <span className="text-small whitespace-nowrap text-text-secondary tabular-nums">
        {xp} / {RANK_XP} XP
      </span>
    </div>
  );
}

/** The hero's "Tonight's shift" card. */
export function ShiftObjectives({ className }: { className?: string }) {
  const { done } = useShift();
  const left = OBJECTIVES.filter((o) => !done[o.id]).length;
  return (
    <aside aria-labelledby="shift-title" className={cx("rounded-lg border border-border-default bg-bg-surface/90 p-5 backdrop-blur-[6px]", className)}>
      <h2 id="shift-title" className="flex items-center justify-between font-display text-[18px] leading-6 font-semibold">
        Tonight&apos;s shift <span className="font-mono text-small font-normal text-text-subtle">{left ? `${left} left` : "complete"}</span>
      </h2>
      <ul className="mt-3.5 grid gap-1">
        {OBJECTIVES.map((o) => {
          const d = !!done[o.id];
          return (
            <li key={o.id}>
              <a href={o.href} className="flex items-center gap-3 rounded-md px-2.5 py-2 text-[14px] transition-colors duration-[var(--uh-duration-fast)] hover:bg-bg-raised">
                <span
                  aria-hidden
                  className={cx("grid size-5 shrink-0 place-items-center rounded-full border-[1.5px]", d ? "border-status-success bg-status-success" : "border-border-strong")}
                >
                  {d && (
                    <svg width="10" height="10" viewBox="0 0 10 10">
                      <path d="M1.5 5.2 4 7.5 8.5 2.5" className="fill-none stroke-text-on-amber" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span className={cx(d && "text-text-secondary line-through decoration-text-muted")}>{o.label}</span>
                <span className="sr-only">{d ? "(done)" : "(to do)"}</span>
                <XpChip xp={o.xp} done={d} unit={false} className="ml-auto" />
              </a>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-small text-text-subtle">Earn 100 XP on this page to make Builder. It&apos;s a taste of the game; your real progress starts in mission 0.</p>
    </aside>
  );
}

export function XpChip({ xp, done = false, unit = true, className }: { xp: number; done?: boolean; unit?: boolean; className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full border px-[7px] font-mono text-[12px] leading-[18px] whitespace-nowrap",
        done ? "border-status-success text-status-success" : "border-brand-amber text-brand-amber",
        className,
      )}
    >
      +{xp}
      {unit && " XP"}
    </span>
  );
}

/** Shown once, when the page's XP reaches 100. */
export function RankUpToast() {
  const { toast, closeToast } = useShift();
  if (!toast) return null;
  return (
    <div
      role="status"
      className="fixed right-4 bottom-4 z-[var(--uh-z-toast)] grid w-[min(380px,calc(100%-32px))] grid-cols-[56px_minmax(0,1fr)] gap-3.5 rounded-lg border border-brand-amber bg-bg-raised p-5 motion-safe:animate-[uh-in_320ms_var(--ease-ui)]"
    >
      <svg width="56" height="56" viewBox="-50 -50 100 100" aria-hidden>
        <polygon points="0,-44 38,-22 38,22 0,44 -38,22 -38,-22" className="fill-brand-amber" />
        <path d="M-14 0 L-4 10 L16 -10" className="fill-none stroke-text-on-amber" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div>
        <p className="font-semibold">Shift complete. You made Builder.</p>
        <p className="mt-1 text-small text-text-secondary">That was the warm-up. Mission 0 is the real thing, and it keeps your score.</p>
        <span className="mt-2 inline-block -rotate-[4deg] rounded-[8px] border-2 border-brand-amber px-2.5 font-display text-[16px] leading-6 font-semibold text-brand-amber uppercase">
          Builder
        </span>
        <div className="mt-3.5 flex gap-2">
          <Link href="/play/intro" onClick={() => track("cta_clicked", { location: "rank_up" })} className={buttonClass("primary", "sm", "max-md:hidden")}>
            Play the first mission
          </Link>
          <button type="button" onClick={closeToast} className={buttonClass("ghost", "sm")}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
