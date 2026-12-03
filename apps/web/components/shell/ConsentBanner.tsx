"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { consentPending, setConsent } from "@/lib/client/analytics";
import { Button } from "../ui/Button";

/**
 * Shown once, until answered. Analytics run cookieless either way; this only decides whether we
 * may keep one random id across visits so a returning player counts once. Not a modal: the page
 * stays usable, and ignoring it means no persistent id. A slim bar along the bottom edge: the page
 * reserves its height (--uh-dock), so it never covers content, and floating buttons sit above it.
 */
export function ConsentBanner() {
  const [show, setShow] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => setShow(consentPending()), []);
  useEffect(() => {
    const el = bar.current;
    if (!show || !el) return;
    const root = document.documentElement;
    const ro = new ResizeObserver(() => root.style.setProperty("--uh-dock", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--uh-dock");
    };
  }, [show]);
  if (!show) return null;
  const answer = (granted: boolean) => {
    setConsent(granted ? "granted" : "denied");
    setShow(false);
  };
  return (
    <div
      ref={bar}
      role="region"
      aria-label="Analytics choice"
      className="fixed inset-x-0 bottom-0 z-[var(--uh-z-toast)] border-t border-border-default bg-bg-surface py-2.5 pr-4 pl-16 motion-safe:animate-[uh-in_200ms_var(--ease-ui)]"
    >
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-6 gap-y-2">
        <p className="min-w-[280px] flex-1 text-small text-text-secondary">
          <span className="font-semibold text-text-primary">No tracking cookies.</span> We count page views and mission steps to see where players get stuck. May we keep one random id
          in this browser so your visits count as one player? Your code and email are never sent.{" "}
          <Link href="/privacy#analytics" className="underline hover:text-brand-amber">
            Details
          </Link>
        </p>
        <div className="flex shrink-0 gap-2">
          <Button variant="ghost" size="sm" onClick={() => answer(false)}>
            No, this visit only
          </Button>
          <Button variant="secondary" size="sm" onClick={() => answer(true)}>
            Allow
          </Button>
        </div>
      </div>
    </div>
  );
}
