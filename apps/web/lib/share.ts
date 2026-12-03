/**
 * Share links for badges, license cards and certificates. Pure (server and client).
 * Shared links carry ?ref=badge so landings and signups from them can be counted.
 */
import { TIER_LABEL, type Badge } from "@underhood/content/badges";

/** Absolute site URL for share links (same source as metadataBase in app/layout.tsx). */
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

export const withRef = (path: string) => `${SITE_URL}${path}${path.includes("?") ? "&" : "?"}ref=badge`;

/** "Earned Distinction: Zero Incidents on Underhood. Finished The Loop without ... 2.4% of players have it." */
export function badgeShareText(b: Pick<Badge, "tier" | "name" | "share">, rarity?: string | null): string {
  const tier = b.tier === "hidden" ? "a hidden badge" : TIER_LABEL[b.tier];
  const tail = rarity ? ` ${rarity.replace(/^Earned by /, "").replace(/ of players$/, " of players have it")}.` : "";
  return `Earned ${tier}: ${b.name} on Underhood. ${b.share}${tail}`;
}

export function licenseShareText(name: string): string {
  return `Earned the ${name} license on Underhood. Proved it by hand, with the AI locked, before delegating it.`;
}

export function certificateShareText(certName: string): string {
  return `Passed ${certName}. 30-minute exam, AI offline, scored on the server. Pass mark 80%.`;
}

export type Network = "linkedin" | "x";

/** LinkedIn's feed composer with prefilled text (the link goes in the text so the card unfurls). */
export function linkedinShareUrl(text: string, url: string): string {
  return `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(`${text} ${url}`)}`;
}

export function xShareUrl(text: string, url: string): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
}

/**
 * LinkedIn's prefilled "Add license or certification" form. No API or approval needed; LinkedIn
 * shows a "Show credential" button linking to certUrl. NEXT_PUBLIC_LINKEDIN_ORG_ID (the Underhood
 * company page id) adds the logo; without it organizationName is used.
 */
export function linkedinAddCertUrl(c: { name: string; issuedAt: string; certUrl: string; certId: string }): string {
  const d = new Date(c.issuedAt);
  const org = process.env.NEXT_PUBLIC_LINKEDIN_ORG_ID;
  const params: [string, string][] = [
    ["startTask", "CERTIFICATION_NAME"],
    ["name", c.name],
    ...(org ? ([["organizationId", org]] as [string, string][]) : []),
    ["organizationName", "Underhood"],
    ["issueYear", String(d.getUTCFullYear())],
    ["issueMonth", String(d.getUTCMonth() + 1)],
    ["certUrl", c.certUrl],
    ["certId", c.certId],
  ];
  return `https://www.linkedin.com/profile/add?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
}
