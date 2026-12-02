"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SignInCard } from "@/components/auth/SignInCard";
import { Cube } from "@/components/ui/Cube";
import { fetchMe } from "@/lib/client/me";
import { safeNext } from "@/app/signin/SignInClient";

export function VerifyClient() {
  const q = useSearchParams();
  const router = useRouter();
  const [expired, setExpired] = useState(!!q.get("error"));
  useEffect(() => {
    if (expired) return;
    // The session cookie is set; /api/me also merges any guest progress for this account.
    void fetchMe(true).then((m) => {
      if (!m.user) return setExpired(true);
      router.replace(m.user.handle ? safeNext(q.get("next")) : "/welcome");
    });
  }, [expired, q, router]);
  if (expired) return <SignInCard title="That link has expired" body="Links work once, for 15 minutes. Send a new one." initialError={undefined} />;
  return (
    <div className="flex flex-col items-center gap-4" aria-live="polite">
      <Cube size={48} pulse label="Verifying" />
      <p className="text-text-secondary">Signing you in…</p>
    </div>
  );
}
