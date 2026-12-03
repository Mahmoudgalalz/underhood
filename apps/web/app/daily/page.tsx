import type { Metadata } from "next";
import { DailyClient } from "./DailyClient";

/** A static shell: today's puzzle comes from /api/daily (cached at the edge until midnight UTC). */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Daily Diff · Underhood",
  description: "One AI-written patch a day with one flaw in it. Find the line, name the flaw, share your result. Works on your phone, no account needed.",
  alternates: { canonical: "/daily" },
  openGraph: {
    title: "Daily Diff · Underhood",
    description: "One AI-written patch. One flaw. Can you spot it?",
    url: "/daily",
  },
};

export default function DailyPage() {
  return <DailyClient />;
}
