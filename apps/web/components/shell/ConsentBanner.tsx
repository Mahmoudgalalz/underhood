"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { consentPending, setConsent } from "@/lib/client/analytics";
import { Button } from "../ui/Button";

/**
 * Shown once, until answered. Analytics run cookieless either way; this only decides whether we
 * may keep one random id across visits so a returning player counts once. Not a modal: the page
 * stays usable, and ignoring it means no persistent id.
 */
export function ConsentBanner() {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(consentPending()), []);
  if (!show) return null;
  const answer = (granted: boolean) => {
    setConsent(granted ? "granted" : "denied");
    setShow(false);
  };
  return (
    <div
      role="region"
      aria-label="Analytics choice"
      className="fixed bottom-14 left-1/2 z-[var(--uh-z-toast)] w-[min(560px,calc(100vw-32px))] -translate-x-1/2 rounded-lg border border-border-default bg-bg-raised p-4 motion-safe:animate-[uh-in_200ms_var(--ease-ui)]"
    >
      <p className="text-small">
        <span className="font-semibold">No tracking cookies.</span> We count page views and mission steps to see where players get stuck. May we keep one random id in
        this browser so your visits count as one player? Your code and email are never sent. <Link href="/privacy#analytics" className="underline hover:text-brand-amber">Details</Link>
      </p>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => answer(false)}>
          No, this visit only
        </Button>
        <Button variant="secondary" size="sm" onClick={() => answer(true)}>
          Allow
        </Button>
      </div>
    </div>
  );
}
