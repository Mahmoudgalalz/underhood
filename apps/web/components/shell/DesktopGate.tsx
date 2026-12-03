"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { buttonClass } from "../ui/Button";
import { Wordmark } from "./Wordmark";

const WIDE = "(min-width: 1024px)";

/**
 * Gameplay is desktop-only (spec: under 1024 px, show "best on desktop" instead). On a small
 * screen this shows that page, with today's Daily Diff as the thing to play here, and never
 * mounts the mission (no editor, no 3D). Nothing renders until the width is known.
 */
export function DesktopGate({ children }: { children: React.ReactNode }) {
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  if (wide === null) return <div className="min-h-dvh" />;
  if (wide) return <>{children}</>;
  return <BestOnDesktop />;
}

function BestOnDesktop() {
  const [copied, setCopied] = useState(false);
  return (
    <main className="mx-auto flex min-h-dvh max-w-[520px] flex-col px-4 py-8">
      <Wordmark size={20} />
      <h1 className="mt-12 font-display text-[32px] leading-[1.1] font-semibold tracking-[-0.02em]">Missions are best on desktop.</h1>
      <p className="mt-3 text-text-secondary">A shift needs a keyboard and a wide screen: code, tests and the city side by side. Open this link on a computer to play.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/daily" className={buttonClass("primary", "lg")}>
          Play today&apos;s Daily Diff
        </Link>
        <button
          type="button"
          className={buttonClass("secondary", "lg")}
          onClick={() => navigator.clipboard?.writeText(window.location.href).then(() => setCopied(true), () => {})}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
      <p className="mt-3 text-small text-text-subtle">The Daily Diff works here: one patch, one flaw, about a minute.</p>
    </main>
  );
}
