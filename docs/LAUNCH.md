# Launch

What has to be true before Underhood opens to the public, what's done, and what needs a human. Updated 3 December 2026.

Legend: **done** (in the code), **human** (needs a person, an account or a decision), **check** (verify on staging).

## Checklist

### Domain and hosting

- [ ] **human** Domain: check `underhood.dev`, then `playunderhood.com` (spec, Brand identity). Not checked yet. Today the app runs on `underhood.kroking.dev`; moving means new `routes` in `apps/web/wrangler.jsonc`, a new `APP_URL`, a new Turnstile hostname, the GitHub OAuth callback URL, and Resend's sending domain (SPF and DKIM).
- [x] **done** Worker size on the Free plan: `node scripts/check-size.mjs` gives **2.20 MiB gzip of a 3.00 MiB limit** (10.66 MiB raw) on 3 December 2026, with the cron entry (`custom-worker.ts`) included. The deploy script runs this check every time. About 0.8 MiB of headroom: watch it as features land.
- [x] **done** Cron Triggers: `custom-worker.ts` adds a `scheduled` handler to OpenNext's worker; `wrangler.jsonc` has 2 crons per environment. Workers Free allows 5 per account, and staging plus production use 4, so new jobs share a trigger: the hourly one runs `incidents`, then `challenges` (`CRONS` in `custom-worker.ts`). Locally, `curl -X POST localhost:3000/api/cron/challenges` runs one batch.
- [ ] **check** After the first deploy with crons: Workers dashboard, Triggers shows both crons, and the logs show a `[cron] incidents` line every hour.

### Cost and free-tier limits

**Claude (Anthropic API, paid per token).** About $0.0003 per grading or Echo call, capped at 80 calls per player per day (`DAILY_CAP` in `apps/web/lib/grader.ts`); past the cap, grading falls back to keywords.

| Daily active players | Typical (about 10 calls each: 2 missions a day) | Worst case (every player hits 80) |
|---|---|---|
| 100 | $0.30 / day | $2.40 / day |
| 1,000 | $3 / day | $24 / day |
| 10,000 | $30 / day | $240 / day |

Worst case is a ceiling, not a forecast: 80 calls is about 15 missions in a day. Postmortems add at most one call per incident. Set a monthly spend limit in the Anthropic console (**human**) at about 3x the typical figure for the expected player count; past it, grading quietly falls back to keywords.

**Resend (free: 100 emails a day, 3,000 a month).** Shared by magic links and the opt-in emails. The crons are capped so they can't use it up: incident emails at most 2 per hourly run (48 a day), on-call digest at most 15 per daily run, each player at most once per ISO week (`apps/web/lib/cron.ts`). That leaves at least 37 a day for sign-in links, which is tight past roughly 30 sign-ups a day. **human**: move to Resend's paid plan (50,000 a month) before public launch, then raise `INCIDENTS_PER_RUN` and `ONCALL_PER_RUN`.

**Weekly challenge announcements** (`apps/web/lib/challenge-email.ts`) are on by default for every player with a verified email (`settings.challengeEmail !== false`), so they are the biggest bulk send. They run on the hourly trigger after incidents, and from "Send now" on the admin page, at most `CHALLENGE_EMAILS_PER_RUN = 40` a run and `CHALLENGE_EMAILS_PER_DAY = 40` a UTC day, in one request to Resend's batch endpoint. On the free tier that means one batch a day: 120 players take 3 days to all hear about a challenge. Worst case for a day is now 48 + 15 + 40 = 103 bulk emails, over the cap before any sign-in link; in practice incidents are far below 48, but this is one more reason for the paid plan before launch. Once there, raise both constants (Resend's batch endpoint takes 100 per request). Every send is recorded in `email_sends` (one row per player and challenge) **before** it goes out, so overlapping runs and reruns never send twice; if a run dies mid-send, those players get nothing rather than two emails. A send Resend refuses is marked `failed` and not retried. Each email has a signed one-click unsubscribe link (HMAC of the user id with `BETTER_AUTH_SECRET`, no sign-in needed) and `List-Unsubscribe` / `List-Unsubscribe-Post` headers.

**PostHog (free: 1 million events a month).** At about 60 events per active player per day, that's roughly 550 daily active players. Past it, PostHog stops ingesting until the next month; the game is unaffected. **human**: in the PostHog project, turn on "Discard client IP data" and set a billing limit of $0.

**Cloudflare Workers Free.** 100,000 requests a day (static pages and assets are free), 10 ms CPU per request. Every handler is one or two D1 round trips; Claude calls are I/O, not CPU.

### Legal and data

- [x] **done** Privacy and Terms written from what the code actually stores and sends (`apps/web/app/privacy`, `apps/web/app/terms`), dated, with a visible "Draft" line.
- [ ] **human** Legal review of both. Fill in the operator's name and address (placeholders on both pages), governing law, and confirm the age limit (16) and the liability wording. Then remove `draft` from both `LegalPage` calls.
- [ ] **human** Data processing agreements with Cloudflare, Anthropic, Resend and PostHog (all offer standard DPAs; accept them in each dashboard).
- [x] **done** Data export (Settings, Your data, Export my data; `GET /api/me/export`) and delete (Settings, Danger zone), covering every table including badges, certificates, exams, Daily Diff, Gauntlet, drills, weekly challenge entries, bulk email sends, reports and waitlists.
- [ ] **human** Weekly challenge announcement emails are on by default (one-click unsubscribe in each, and a switch in Settings). Have the legal review confirm that default for EU players, and mention these emails on the privacy page.
- [x] **done** Analytics consent: cookieless always, persistent id only with consent (docs/ANALYTICS.md).
- [ ] **human** Decide how long `reports` rows are kept once handled (the privacy page says "until the problem is handled"); delete them by hand until there's a job for it.

### Admin area

`/admin` (analytics from D1) and `/admin/challenges` (weekly challenges and their emails). Everyone else gets a 404 for the pages and a 403 from `/api/admin/*`; admins see "Admin" in the avatar menu. A player is an admin if `user.role = 'admin'` or their email is in the comma-separated `ADMIN_EMAILS` var (`apps/web/lib/admin.ts`).

- [ ] **human** Make the first admin, either way:
  - **Var:** set `ADMIN_EMAILS` in `apps/web/wrangler.jsonc` under `env.production.vars` (and `env.staging.vars`), then deploy. Locally, put `ADMIN_EMAILS=you@example.com` in `apps/web/.dev.vars`.
  - **Role (no deploy):** sign in once so the account exists, then
    ```sh
    pnpm --filter @underhood/web exec wrangler d1 execute DB --remote --env production --command "UPDATE user SET role = 'admin' WHERE email = 'you@example.com'"
    ```
    (`--local` instead of `--remote --env production` for local dev). Revoke with `role = 'player'`.
- [x] **done** Weekly challenges: drafts, preview, publish, archive, standings, and announcement emails from the hourly cron (see Resend above). A challenge published after its start sends its first batch at once.

### Support

- [x] **done** Report a problem: a button on every screen except the landing page (icon-only on the mission screen), writes the `reports` table with the page and the attempt id. Signed-in players are rate-limited; guests pass Turnstile.
- [ ] **human** Support email: the site uses `hello@kroking.dev` as a placeholder (landing footer, Privacy, Terms). Pick the real address (for example `support@` on the final domain), make sure someone reads it, and replace it in those three places.
- [ ] **human** Read reports at least daily during the beta:

```bash
pnpm --filter @underhood/web exec wrangler d1 execute DB --remote --env production --command "SELECT created_at, page, attempt_id, text FROM reports ORDER BY created_at DESC LIMIT 50"
```

### Closed beta (2 weeks, 50 to 100 players, before public launch)

A 10-person playtest shows whether the game works. It can't show whether people come back. The beta can.

1. **Invite list.** Use the teams waitlist (`waitlist`, with `team_size` and `role`) and the next-district waitlist (`district_waitlist`). Aim for a mix: about two thirds individual developers (`role = developer`, `team_size = 1`), one third leads and managers who'd bring a team.

```bash
pnpm --filter @underhood/web exec wrangler d1 execute DB --remote --env production --command "SELECT email, team_size, role, created_at FROM waitlist ORDER BY created_at LIMIT 150"
```

2. **Gate.** Keep production public but unannounced, or put Cloudflare Access (free up to 50 users) in front with an allowlist; for 50 to 100 players, unannounced plus `?ref=beta` links is enough.
3. **Invite email.** Send by hand (or a one-off Resend batch, counted against the daily cap): one link with `?ref=beta`, what to expect, and "use Report a problem for anything odd".
4. **Measure** (docs/ANALYTICS.md): the funnel by `ref`, day-1 and day-7 return from D1, missions mastered per weekly active player, the learning check gain (`post - pre`), and opt-in rates for the two emails.
5. **Exit criteria for public launch:** no open severity-1 reports; day-7 return at or above 20%; the mission 0 to signup step at or above 25%; Claude spend per player in line with the table above; the Worker never over 10 ms CPU at p99 (Workers Logs).
6. Survey at the end of week 2: three questions (would you recommend it, what nearly made you stop, what would you pay for).

### Before the announcement

- [ ] **human** Turn on Resend's paid plan; raise cron caps.
- [ ] **human** Production Turnstile site key in `wrangler.jsonc`, PostHog key, real D1 ids (`pnpm cf:setup`).
- [ ] **check** Run one incident email and one on-call digest end to end on staging (opt in, play until an incident fires, wait for the hourly cron).
- [ ] **check** Learning check: take the pre-check on staging as a guest, sign up, confirm the score moved to the account (`settings.learningCheck`).
- [ ] **human** Trailer or no trailer for mobile visitors (plan: Growth).

## Growth and monetization hypothesis

Individuals play free, always: the game is the funnel, and a player who learns to review AI code is the proof. Growth comes from things players already want to share: the Daily Diff result, license and badge cards, the public profile and its postmortems, and "challenge a friend" on Spot the bug. Every shared link carries `?ref=` so the share-to-signup rate is measurable.

Revenue comes from **Teams, priced per seat**: a manager assigns missions and districts, and sees review accuracy by person and by flaw category ("your team approves unhandled rejections 40% of the time"). That's a number an engineering manager onboarding juniors can't get anywhere else. The teams waitlist asks for team size and role now so demand can be sized before anything is built. Later districts may become a **Pro** tier for individuals, once there are enough of them that The Loop alone still feels complete for free players. Nothing in the data model blocks either: progress is per user, and teams would be a membership table on top.

What would prove it wrong: few `manager` or `lead` sign-ups on the teams waitlist, or teams that join but don't assign missions. Revisit after the beta.
