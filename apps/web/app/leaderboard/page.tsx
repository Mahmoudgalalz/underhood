import type { Metadata } from "next";
import { LeaderboardClient } from "./LeaderboardClient";

/** A static shell: the boards come from /api/leaderboard. */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Leaderboard · Underhood",
  description: "Who earned the most XP this week and of all time on Underhood.",
  alternates: { canonical: "/leaderboard" },
};

export default function LeaderboardPage() {
  return <LeaderboardClient />;
}
