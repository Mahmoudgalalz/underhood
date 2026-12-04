import type { Metadata } from "next";
import { requireAdminPage } from "@/lib/admin";
import { AppShell } from "@/components/challenges/AppShell";
import { AdminNav } from "@/components/admin/AdminNav";
import { AdminChallenge } from "./AdminChallenge";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Challenge · Admin · Underhood", robots: { index: false } };

export default async function AdminChallengePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  return (
    <AppShell wide>
      <AdminNav current="/admin/challenges" />
      <AdminChallenge id={(await params).id} />
    </AppShell>
  );
}
