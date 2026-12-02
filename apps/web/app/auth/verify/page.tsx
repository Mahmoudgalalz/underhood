import type { Metadata } from "next";
import { Suspense } from "react";
import { Wordmark } from "@/components/shell/Wordmark";
import { VerifyClient } from "./VerifyClient";

export const metadata: Metadata = { title: "Signing you in · Underhood" };

/** Better Auth verifies the token at /api/auth/magic-link/verify and lands here. */
export default function VerifyPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-10 p-6">
      <Wordmark />
      <Suspense>
        <VerifyClient />
      </Suspense>
    </main>
  );
}
