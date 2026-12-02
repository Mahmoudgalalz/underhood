import type { Metadata } from "next";
import { Suspense } from "react";
import { Wordmark } from "@/components/shell/Wordmark";
import { SignInClient } from "./SignInClient";

export const metadata: Metadata = { title: "Sign in · Underhood" };

export default function SignInPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-10 p-6">
      <Wordmark />
      <Suspense>
        <SignInClient />
      </Suspense>
    </main>
  );
}
