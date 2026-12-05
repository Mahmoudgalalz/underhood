import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/shell/LegalPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Privacy · Underhood", alternates: { canonical: "/privacy" } };

// LEGAL-REVIEW: written from what the code stores and sends (packages/db/src/schema.ts, apps/web/lib).
// Keep it in step with the code: a new table, processor or event means a change here.
const CONTACT = "hello@kroking.dev";

export default function Privacy() {
  return (
    <LegalPage title="Privacy" updated="3 December 2026" draft>
      <p>
        Underhood is a game. We keep what we need to run it and to see where players get stuck, and nothing to sell. This page lists exactly what that is. Underhood
        is run by [operator name and address, to be added before launch]. Questions or requests: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>

      <h2>The short version</h2>
      <ul>
        <li>You can play the first mission without an account. Until you sign up, your progress stays in your browser.</li>
        <li>With an account we store your email, your handle and what you did in the game.</li>
        <li>Your written answers and briefs are sent to Anthropic&apos;s Claude to be graded. Your email isn&apos;t.</li>
        <li>No advertising, no tracking cookies, no selling data.</li>
        <li>You can download everything we hold about you, or delete it, from Settings at any time.</li>
      </ul>

      <h2>Before you sign up</h2>
      <p>
        Mission 0 runs entirely in your browser. Your progress is kept in this browser&apos;s storage (IndexedDB, plus a random guest id in localStorage) so you can
        pick up where you left off. Nothing about you is stored on our servers. The code you write runs in your browser, in a sandbox; it is never uploaded.
      </p>
      <p>
        When you sign up, your guest progress is uploaded once so it can join your account. The upload is deleted after it&apos;s merged, or after 7 days if it never
        is.
      </p>

      <h2>What we store with an account</h2>
      <table>
        <thead>
          <tr>
            <th>What</th>
            <th>Why</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Email address</td>
            <td>To sign you in, and for the emails you choose to get. Never shown publicly.</td>
          </tr>
          <tr>
            <td>
              From GitHub, if you sign in with it: your GitHub user id, username, display name, photo, bio, location and website (all public on GitHub), and the
              token GitHub returns
            </td>
            <td>
              To sign you in, and to show your GitHub photo and details on your public profile and on leaderboards. You can switch to a generated avatar and hide the
              details in Settings. We ask only for <code>read:user</code> and <code>user:email</code>, and use the token only to read your public profile when you
              sign in.
            </td>
          </tr>
          <tr>
            <td>Handle, rank, XP, licenses, badges, certificates</td>
            <td>The game. These appear on your public profile.</td>
          </tr>
          <tr>
            <td>Mission attempts: your brief, the patch you got, your review verdict and flagged lines, test results your browser reports, your answers, scores</td>
            <td>To score missions, schedule incidents and show your progress. Your code itself is not stored.</td>
          </tr>
          <tr>
            <td>Incidents, traces and written postmortems</td>
            <td>The incident and on-call parts of the game. Postmortems are shown on your public profile.</td>
          </tr>
          <tr>
            <td>Daily Diff, Gauntlet, drill and exam results</td>
            <td>Scores, streaks and weekly leaderboards (leaderboards show your handle only).</td>
          </tr>
          <tr>
            <td>Settings, including the learning check (your score on 5 questions before mission 1 and after mission 8)</td>
            <td>Your preferences, and to measure whether the game teaches anything.</td>
          </tr>
          <tr>
            <td>Your answer to &quot;How do you use AI for code today?&quot; if you give one</td>
            <td>To understand who plays. Optional.</td>
          </tr>
          <tr>
            <td>Sign-in sessions: when they started, IP address and browser user agent</td>
            <td>To keep you signed in and to let you sign out everywhere. Kept for the life of the session (30 days, rolling).</td>
          </tr>
          <tr>
            <td>A daily count of grading calls</td>
            <td>To cap AI cost per player (80 a day).</td>
          </tr>
          <tr>
            <td>Problem reports you send, with the page and attempt they came from</td>
            <td>To fix what&apos;s broken.</td>
          </tr>
          <tr>
            <td>Waitlist emails (teams, or the next district), with the team size and role you pick</td>
            <td>To write once when that opens. Nothing else.</td>
          </tr>
        </tbody>
      </table>
      <p>
        Your public profile at <span className="font-mono">/u/your-handle</span> shows your handle, avatar, rank, XP, licenses, badges, missions, review accuracy and
        postmortems. Never your email.
      </p>

      <h2>Who else handles your data</h2>
      <p>We use a few services to run Underhood. Each one gets only what it needs.</p>
      <ul>
        <li>
          <strong>Cloudflare</strong> hosts the site, the database (D1) and the request logs, and runs Turnstile, the bot check on the sign-in, waitlist and report forms. If we route grading calls through Cloudflare AI Gateway,
          it keeps a log of those calls for cost and debugging.
          Turnstile looks at signals from your browser to tell people from bots; it sets no tracking cookie.
        </li>
        <li>
          <strong>Anthropic</strong> (Claude API) grades your briefs, written answers and postmortems, and writes Echo&apos;s replies when you ask why. We send the
          text you wrote, the mission&apos;s description and its rubric. We don&apos;t send your email, handle or account id. Anthropic doesn&apos;t use API data to
          train its models. If the call fails or the daily cap is reached, grading happens on our servers by keyword instead.
        </li>
        <li>
          <strong>Resend</strong> sends our emails: sign-in links, and the incident and on-call emails if you turn them on. It receives your email address and the
          message.
        </li>
        <li>
          <strong>GitHub</strong>, only if you choose to sign in with it.
        </li>
        <li>
          <strong>PostHog</strong> receives product analytics events (below).
        </li>
      </ul>
      <p>Some of these companies are in the United States, so your data may be processed there.</p>

      <h2 id="analytics">Analytics and cookies</h2>
      <p>
        We count events like &quot;mission 2 started&quot; or &quot;review submitted&quot;, with the mission, the phase and a score, to see where players get stuck and
        whether the game teaches anything. Events never contain your email, your code or your written answers. The page address is sent without its query string.
        We don&apos;t use PostHog&apos;s script, autocapture or session recording.
      </p>
      <p>
        <strong>No tracking cookies.</strong> By default, each visit gets a random id kept in your tab&apos;s session storage, gone when you close the tab, and no
        profile is built. The first time you visit we ask whether we may keep one random id in this browser so your visits count as one player; if you allow it, and
        you&apos;re signed in, events use your account id. You can change your answer any time in <Link href="/settings">Settings</Link> (Your data), or by clearing
        this site&apos;s storage.
      </p>
      <p>
        The only cookies are the ones that make the site work: your sign-in session (<span className="font-mono">uh.session…</span>) and, while you&apos;re a guest,
        a cookie that links your guest progress to your account when you sign up (<span className="font-mono">uh_guest</span>). Your browser also keeps a few
        settings in local storage: your analytics choice, dismissed tips, the 2D/3D view and the learning check.
      </p>

      <h2>Email</h2>
      <p>
        You get a sign-in link when you ask for one. Everything else is off until you turn it on in Settings: one email when an incident fires in your city, and a
        weekly on-call email while you&apos;ve played in the last 30 days. Every one of those links back to the switch that turns it off. Waitlists get one email when
        the thing opens.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Account data stays until you delete your account. Guest uploads that never merge are deleted after 7 days. Problem reports are kept until the problem is
        handled. Request logs at Cloudflare are kept for a few days. Database point-in-time backups (Cloudflare D1 Time Travel) roll off after 7 days, so deleted
        data leaves the backups within 7 days.
      </p>

      <h2>Your rights and controls</h2>
      <ul>
        <li>
          <strong>Download your data:</strong> Settings, Your data, Export my data. You get one JSON file with every row we hold about your account. Session and
          sign-in tokens are left out on purpose.
        </li>
        <li>
          <strong>Delete your account:</strong> Settings, Danger zone. Everything tied to your account is deleted at once, including waitlist entries under the same
          email.
        </li>
        <li>
          <strong>Correct it:</strong> change your handle in Settings, or write to us.
        </li>
        <li>
          If you&apos;re in the EU, the UK or a place with similar laws, you can also object to processing, ask us to restrict it, and complain to your data
          protection authority. Our legal bases: running the game you asked for (contract), keeping it secure and improving it (legitimate interests), and your
          consent for the persistent analytics id and the optional emails.
        </li>
      </ul>

      <h2>Children</h2>
      <p>Underhood is for working developers and learners. It isn&apos;t meant for children under 16, and we don&apos;t knowingly collect their data.</p>

      <h2>Changes</h2>
      <p>If this page changes in a way that matters, we&apos;ll say so on the site, and by email if you have an account. The date at the top is the last change.</p>
    </LegalPage>
  );
}
