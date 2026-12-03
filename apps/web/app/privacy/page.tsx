import type { Metadata } from "next";
import { LegalPage } from "@/components/shell/LegalPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Privacy · Underhood", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy">
      <p>Underhood keeps as little about you as it can to run the game.</p>
      <h2>Before you sign up</h2>
      <p>Your progress lives in your browser (localStorage and IndexedDB). Nothing about you is stored on our servers until you create an account.</p>
      <h2>With an account</h2>
      <p>
        We store your email (or your GitHub id and avatar if you sign in with GitHub), your handle, your mission attempts and scores, and the settings you
        choose. Your public profile at /u/your-handle shows your handle, rank, XP, licenses and completed missions, never your email.
      </p>
      <h2>Your code</h2>
      <p>The code you write runs only in your browser. We store the files you submit with each attempt so your score and incidents can be computed.</p>
      <h2>Service providers</h2>
      <p>
        The site runs on Cloudflare (hosting, database and bot checks). Your written answers, your brief and the code lines you ask Echo about are sent to Anthropic&apos;s Claude API to grade them and write Echo&apos;s replies; nothing that identifies you is sent with them. Sign-in emails are sent with Resend. Product
        analytics, when enabled, go to PostHog and contain no email or code.
      </p>
      <h2>Deleting your data</h2>
      <p>Settings → Delete account removes your account and every row tied to it, at once.</p>
    </LegalPage>
  );
}
