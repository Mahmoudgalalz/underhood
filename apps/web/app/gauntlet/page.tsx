import type { Metadata } from "next";
import { GauntletClient } from "./GauntletClient";

export const metadata: Metadata = { title: "Review Gauntlet · Underhood", robots: { index: false } };

export default function GauntletPage() {
  return <GauntletClient />;
}
