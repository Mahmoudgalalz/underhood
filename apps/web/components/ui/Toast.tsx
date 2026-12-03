"use client";
import { createContext, useCallback, useContext, useState } from "react";
import { cx } from "./cx";

type Tone = "info" | "success" | "warning" | "incident";
type T = { id: number; tone: Tone; text: string };
const Ctx = createContext<(text: string, tone?: Tone) => void>(() => {});
export const useToast = () => useContext(Ctx);
const border: Record<Tone, string> = { info: "border-l-data-cyan", success: "border-l-status-success", warning: "border-l-status-warning", incident: "border-l-status-incident" };

/** Bottom-right, above the Report button and the consent bar, 360 px, 3 px status border; auto-dismiss after 5 s except incidents. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<T[]>([]);
  const push = useCallback((text: string, tone: Tone = "info") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, tone, text }]);
    if (tone !== "incident") setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 5000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="fixed right-4 bottom-[calc(var(--uh-dock)+60px)] z-[var(--uh-z-toast)] flex w-[360px] flex-col gap-2" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={cx("flex items-start justify-between gap-3 rounded-md border border-border-default border-l-[3px] bg-bg-raised p-3 text-small motion-safe:animate-[uh-in_200ms_var(--ease-ui)]", border[t.tone])}>
            <span>{t.text}</span>
            <button className="text-text-subtle hover:text-text-primary" onClick={() => setItems((x) => x.filter((y) => y.id !== t.id))} aria-label="Dismiss">
              ×
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
