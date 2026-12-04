import type { Metadata } from "next";
import Link from "next/link";
import { setChallengeEmailByToken } from "@/lib/challenge-email";
import { PublicShell } from "@/components/share/PublicShell";
import { buttonClass } from "@/components/ui/Button";
import { UndoUnsubscribe } from "./UndoUnsubscribe";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Unsubscribe · Underhood", robots: { index: false } };

/** The link in every challenge email: one click turns challenge emails off, no sign-in needed. */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ u?: string; t?: string }> }) {
  const { u = "", t = "" } = await searchParams;
  const ok = u && t ? await setChallengeEmailByToken(u, t, false) : false;
  return (
    <PublicShell width={560}>
      {ok ? (
        <section className="space-y-3">
          <h1 className="font-display text-display-sm font-semibold">You&apos;re unsubscribed</h1>
          <p className="text-text-secondary">No more weekly challenge emails. Sign-in links and anything else you turned on in Settings still come.</p>
          <UndoUnsubscribe u={u} t={t} />
        </section>
      ) : (
        <section className="space-y-3">
          <h1 className="font-display text-display-sm font-semibold">That link didn&apos;t work</h1>
          <p className="text-text-secondary">It may be cut short or copied wrong. You can turn challenge emails off in Settings instead.</p>
          <Link href="/settings" className={buttonClass("secondary", "md")}>
            Open Settings
          </Link>
        </section>
      )}
    </PublicShell>
  );
}
