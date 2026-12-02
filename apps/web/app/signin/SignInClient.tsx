"use client";
import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SignInCard } from "@/components/auth/SignInCard";
import { fetchMe } from "@/lib/client/me";

const errors: Record<string, string> = {
  github: "GitHub didn't sign you in. Try again or use email.",
  expired: "That link has expired. Send a new one.",
};

export function SignInClient() {
  const q = useSearchParams();
  const router = useRouter();
  const next = safeNext(q.get("next"));
  // Already signed in: skip the card.
  useEffect(() => {
    void fetchMe().then((m) => m.user && router.replace(m.user.handle ? next : "/welcome"));
  }, [router, next]);
  return <SignInCard title="Back on shift" callbackURL={next} initialError={errors[q.get("error") ?? ""]} />;
}

export function safeNext(n: string | null) {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/city";
}
