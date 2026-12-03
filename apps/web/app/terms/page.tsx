import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/shell/LegalPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Terms · Underhood", alternates: { canonical: "/terms" } };

// LEGAL-REVIEW: plain-language draft. Governing law, liability caps and the operator's details
// need a lawyer before public launch (docs/LAUNCH.md).
const CONTACT = "hello@kroking.dev";

export default function Terms() {
  return (
    <LegalPage title="Terms" updated="3 December 2026" draft>
      <p>
        These terms cover your use of Underhood, a browser game run by [operator name and address, to be added before launch]. By playing or creating an account you
        agree to them. They&apos;re short on purpose. How we handle your data is on the <Link href="/privacy">Privacy</Link> page.
      </p>

      <h2>Early access</h2>
      <p>
        Underhood is free while it&apos;s in early access. Things will change: missions, scoring, ranks and badges may be rebalanced, and progress may be reset if
        we have to. We&apos;ll give notice where we can. If paid plans arrive later (for example for teams), they&apos;ll come with their own terms, and what&apos;s
        free for you now won&apos;t silently start costing money.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>One person per account. Keep access to your email or GitHub account safe; it&apos;s how you sign in.</li>
        <li>You must be at least 16, or the age of digital consent where you live if that&apos;s higher.</li>
        <li>You can delete your account any time in Settings.</li>
      </ul>

      <h2>Fair play</h2>
      <p>Underhood works because scores mean something. Don&apos;t:</p>
      <ul>
        <li>automate play, script answers, or use more than one account to climb leaderboards;</li>
        <li>tamper with the client, the API or other players&apos; data, or try to break the service;</li>
        <li>abuse the sign-in, waitlist or report forms, or send spam through them;</li>
        <li>publish the answer keys to exams or certification sets.</li>
      </ul>
      <p>
        Talking about missions, sharing your approach and writing about what you learned is welcome. We may remove scores, badges or certificates earned by
        cheating, and suspend accounts that break these rules. If we do, we&apos;ll tell you why and you can reply.
      </p>

      <h2>Handles and what you write</h2>
      <p>
        Handles, postmortems and other text that shows on your public profile are public. Keep them free of other people&apos;s personal data and of anything
        offensive. We may rename a handle that impersonates someone or is offensive, and remove text that breaks these rules.
      </p>
      <p>
        You own what you write. You give us permission to store it, grade it (including with Claude, as the Privacy page describes) and show it where the game
        shows it, for as long as your account exists.
      </p>

      <h2>Our content</h2>
      <p>
        The missions, code, art, text and the Underhood name are ours. Code snippets in missions are there for you to learn from; use the ideas freely in your own
        work.
      </p>

      <h2>Certificates and badges</h2>
      <p>
        Ranks, licenses and badges are part of a game. District certificates say exactly what was tested and how, on their public verification page. They are a
        record from Underhood, not an accredited qualification, and we may revoke one earned by cheating.
      </p>

      <h2>AI in the game</h2>
      <p>
        Echo&apos;s patches are written by us, on purpose, some with flaws for you to find. Grading of written answers uses an AI model and can be wrong; if a
        grade looks off, use Report a problem. Nothing Echo says is advice for your real code.
      </p>

      <h2>No warranty</h2>
      <p>
        Underhood is provided as is. We work to keep it running and your progress safe, but we can&apos;t promise it will always be available or free of bugs. To
        the extent the law allows, we aren&apos;t liable for indirect losses, and our total liability is limited to the amount you paid us in the last 12 months
        (which, while it&apos;s free, is nothing). Nothing here limits rights you have under consumer law that can&apos;t be limited.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If these terms change in a way that matters, we&apos;ll say so on the site, and by email if you have an account, before the change takes effect. Questions:{" "}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>, or Report a problem from any screen.
      </p>
    </LegalPage>
  );
}
