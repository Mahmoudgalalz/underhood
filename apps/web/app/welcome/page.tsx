import type { Metadata } from "next";
import { Wordmark } from "@/components/shell/Wordmark";
import { WelcomeClient } from "./WelcomeClient";

export const metadata: Metadata = { title: "Welcome · Underhood" };

export default function WelcomePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-10 p-6">
      <Wordmark />
      <WelcomeClient />
    </main>
  );
}
