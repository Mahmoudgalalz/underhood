import type { Metadata } from "next";
import { DesktopGate } from "@/components/shell/DesktopGate";
import { IntroClient } from "./IntroClient";

export const metadata: Metadata = {
  title: "Your first shift · Underhood",
  description: "Mission 0. Brief Echo, review its patch, deploy it, and prove you own it. No sign-up.",
};

export default function IntroPage() {
  return (
    <DesktopGate>
      <IntroClient />
    </DesktopGate>
  );
}
