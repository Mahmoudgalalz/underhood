"use client";
import { useEffect, useState } from "react";
import { Download, Link2 } from "lucide-react";
import { recordRef, track, type AnalyticsEvent } from "@/lib/client/analytics";
import { downloadCard, type CardSpec } from "@/lib/client/card";
import { linkedinShareUrl, xShareUrl, type Network } from "@/lib/share";
import { buttonClass } from "../ui/Button";

type Kind = "badge" | "license" | "certificate";

/**
 * Post to LinkedIn / Post to X with prefilled text and the page link (?ref=badge), copy link,
 * and "Download card" (a personal PNG drawn in the browser). `addToProfile` adds LinkedIn's
 * "Add license or certification" button for certificates.
 */
export function ShareBar({ kind, id, text, url, card, addToProfile }: { kind: Kind; id: string; text: string; url: string; card?: CardSpec; addToProfile?: string }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const shared = (network: Network | "copy" | "download") => track("badge_shared", { network, kind, id });
  const external = { target: "_blank", rel: "noopener noreferrer" } as const;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {addToProfile && (
        <a href={addToProfile} {...external} className={buttonClass("primary", "sm")} onClick={() => track("cert_added_to_linkedin", { id })}>
          Add to LinkedIn profile
        </a>
      )}
      <a href={linkedinShareUrl(text, url)} {...external} className={buttonClass(addToProfile ? "secondary" : "primary", "sm")} onClick={() => shared("linkedin")}>
        Post to LinkedIn
      </a>
      <a href={xShareUrl(text, url)} {...external} className={buttonClass("secondary", "sm")} onClick={() => shared("x")}>
        Post to X
      </a>
      <button
        type="button"
        className={buttonClass("ghost", "sm")}
        onClick={() => {
          shared("copy");
          navigator.clipboard?.writeText(url).then(() => setCopied(true), () => {});
        }}
      >
        <Link2 size={16} /> {copied ? "Copied" : "Copy link"}
      </button>
      {card && (
        <button
          type="button"
          className={buttonClass("ghost", "sm")}
          disabled={busy}
          onClick={() => {
            shared("download");
            setBusy(true);
            downloadCard(card).finally(() => setBusy(false));
          }}
        >
          <Download size={16} /> Download card
        </button>
      )}
    </div>
  );
}

/** Records a landing from a shared link (`?ref=badge`) and, optionally, a page event. */
export function PageViewed({ page, event, props }: { page: string; event?: AnalyticsEvent; props?: Record<string, unknown> }) {
  useEffect(() => {
    const ref = recordRef();
    if (ref) track("landing_viewed", { ref, page });
    if (event) track(event, { page, ...props });
  }, []); // once per page view
  return null;
}
