import type { Metadata } from "next";
import { LegalPage } from "@/components/shell/LegalPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Terms · Underhood", alternates: { canonical: "/terms" } };

export default function Terms() {
  return (
    <LegalPage title="Terms">
      <p>Underhood is a free game, offered as is, while it's in early access.</p>
      <h2>Fair play</h2>
      <p>Don't attack the service, automate accounts or abuse the sign-in and waitlist forms. We may remove accounts that do.</p>
      <h2>Your handle</h2>
      <p>Handles are public. We may rename or remove a handle that impersonates someone or is offensive.</p>
      <h2>No warranty</h2>
      <p>Scores, ranks and licenses are part of a game and certify nothing. Progress may be reset during early access, with notice where we can.</p>
    </LegalPage>
  );
}
