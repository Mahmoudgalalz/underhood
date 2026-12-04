import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin";
import { defaultWindow } from "@/lib/challenges";
import { AppShell } from "@/components/challenges/AppShell";
import { AdminNav } from "@/components/admin/AdminNav";
import { NewChallenge } from "./NewChallenge";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New challenge · Admin · Underhood", robots: { index: false } };

export default async function NewChallengePage() {
  await requireAdminPage();
  const w = defaultWindow();
  return (
    <AppShell>
      <AdminNav current="/admin/challenges" />
      <h1 className="mt-4 mb-6 font-display text-display-sm font-semibold">New challenge</h1>
      <NewChallenge
        initial={{
          slug: "",
          title: "",
          summary: "",
          body: "",
          kind: "review",
          config: { seed: Math.random().toString(36).slice(2, 10), count: 8, cleanCount: 2, timeLimitSec: 300, maxAttempts: 2 },
          ...w,
        }}
      />
    </AppShell>
  );
}
