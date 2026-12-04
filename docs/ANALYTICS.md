# Analytics

What we measure, why, and how it stays cookieless. Code: `apps/web/lib/client/analytics.ts` (events, consent), `apps/web/components/shell/ConsentBanner.tsx`. The privacy text that players read is `apps/web/app/privacy/page.tsx#analytics`; change both together.

## North star

**Missions mastered per weekly active player.**

- Numerator: attempts that reached `status = "mastered"` in the week (`attempts.completed_at` in the ISO week).
- Denominator: distinct players with at least one `attempts.created_at` in the week.
- Source: D1, not PostHog. It counts signed-in players only, and it doesn't depend on analytics consent. Run it weekly with `wrangler d1 execute` (query below) and post it in the beta channel.

```sql
-- Missions mastered per weekly active player, last 8 ISO weeks.
WITH w AS (
  SELECT strftime('%Y-%W', created_at / 1000, 'unixepoch') AS wk, user_id FROM attempts GROUP BY 1, 2
), m AS (
  SELECT strftime('%Y-%W', completed_at / 1000, 'unixepoch') AS wk, count(*) AS mastered
  FROM attempts WHERE status = 'mastered' AND completed_at IS NOT NULL GROUP BY 1
)
SELECT w.wk, count(DISTINCT w.user_id) AS wap, coalesce(m.mastered, 0) AS mastered,
       round(coalesce(m.mastered, 0) * 1.0 / count(DISTINCT w.user_id), 2) AS per_player
FROM w LEFT JOIN m USING (wk) GROUP BY w.wk ORDER BY w.wk DESC LIMIT 8;
```

Why this one: mastery needs an Echo-free ownership check and a fresh variant, so it rises only when players come back *and* learn. XP or time played would reward grinding.

## Funnel

| # | Step | Event (PostHog) | Filter |
|---|---|---|---|
| 1 | Landing | `landing_viewed` | |
| 2 | Spot the bug | `spot_the_bug_answered` | any |
| 3 | Mission 0 start | `mission_started` | `mission = m0-first-shift` |
| 4 | Mission 0 done | `phase_completed` | `mission = m0-first-shift`, `phase = own` |
| 5 | Signup | `signup_completed` | |
| 6 | Mission 4 | `phase_completed` | `mission = m4-silent-failure`, `phase = own`, `status in (passed, mastered)` |
| 7 | Mission 8 | `phase_completed` | `mission = m8-blocking-the-loop`, `phase = own`, `status in (passed, mastered)` |

Steps 1 to 4 happen in one visit for most players, so they work without a persistent id. Steps 5 to 7 span days. For players who didn't allow a persistent id, read those steps from D1 instead (`attempts` per mission, `user.created_at`); PostHog undercounts them by design.

Watch the drop between 4 and 6: mission 1 is Manual (Echo locked) right after the guided intro. If it's the biggest drop, try mission 2 first (plan: Onboarding).

## Learning

The same 5 questions (`content/learning-check.yaml`: event-loop order, Promise combinators, concurrency, unhandled rejection, blocking the loop) are offered before mission 1 and after mission 8. Graded in the browser; stored in `user.settings.learningCheck` (signed in) or localStorage (guest).

- Event: `learning_check_answered { when: "pre" | "post", score }` (score 0 to 5).
- Report: mean `post - pre` over players who did both (from D1, `json_extract(settings, '$.learningCheck.pre.score')`), next to the mean pre score of players who stopped before mission 8, so a gain isn't just survivorship.

## Consent: the decision

**Cookieless always. A persistent id only with consent.**

- No cookies are set for analytics, ever. We send events with `fetch` to PostHog's `/capture/` endpoint; there is no PostHog script, no autocapture and no session replay.
- **Without consent** (the default, and if the banner is ignored): the distinct id is a random UUID in `sessionStorage` (`underhood.sid`), gone when the tab closes. Events carry `$process_person_profile: false`, so PostHog builds no person profile. One visit can be followed; visits can't be linked.
- **With consent** (banner "Allow", or Settings, Your data): a random UUID in `localStorage` (`underhood.analyticsId`), and the account id once signed in.
- The choice is stored in `localStorage` (`underhood.consent`). Storing the choice is strictly necessary and needs no consent itself.
- The banner shows to everyone once, not just EU visitors: the landing page is static, so we can't geolocate without a Worker request, and one rule is simpler to explain.
- `$current_url` is sent without its query string (magic-link tokens must never reach analytics). Events never carry email, code or free text.
- PostHog project settings to set by hand: **Discard client IP data** on, and data retention as short as the plan allows (docs/LAUNCH.md).

## Events

Every event also carries `$pathname`, `$current_url` (no query), `app_env` and `consent` (bool).

| Event | Properties | Where |
|---|---|---|
| `landing_viewed` | `ref?`, `utm_source?`, `referrer?` (hostname only) | Landing, once per view. `ref` comes from `?ref=` (badge, daily, cert...) |
| `cta_clicked` | `location` (hero, nav, final, rank_up, spot_the_bug, city), `action?` (copy_link) | Landing |
| `spot_the_bug_answered` | `correct`, `tries` | Landing |
| `landing_objective_completed` | `objective`, `xp`, `total` | Landing warm-up shift |
| `waitlist_joined` | `team_size?`, `role?` | Landing, For teams |
| `district_waitlist_joined` | `district`, `location` (landing, city), `signed_in` | Next district card |
| `signup_prompt_shown` | `trigger` (path) | Sign-in card |
| `signup_method_chosen` | `method` (github, email) | Sign-in card |
| `magic_link_sent` | | Sign-in card |
| `signup_completed` | `method` | Welcome |
| `welcome_completed` | `ai_usage` | Welcome |
| `guest_merged` | | First `/api/me` after sign-up |
| `mission_started` | `mission`, `type` | Mission screen |
| `phase_completed` | `mission`, `phase`, plus `score` (brief), `tests_passed` (deploy), `status`, `total` (own) | Mission screen |
| `patch_verdict` | `mission`, `verdict`, `category?` | Mission screen |
| `review_correct` | `mission`, `flaw_category` (null if the patch was clean), `correct` | Mission screen, after Deploy reveals it. Shows which flaws are too easy or too hard |
| `phase_timed` | `mission`, `phase`, `ms` | Mission screen, when a phase ends |
| `energy_spent` | `mission`, `action` (generate, why, hint, rebrief), `amount` | Mission screen |
| `hint_used` | `mission` | Mission screen |
| `mission_abandoned` | `mission`, `phase` | Mission screen, leaving before the result (pagehide or Exit) |
| `license_earned` | `mission`, `license` | Mission result |
| `incident_fired` | `mission` | Mission result |
| `incident_traced` | `correct`, `patch_right`, `category_right` | Incident |
| `postmortem_written` | `score` | Incident |
| `oncall_answered` | `correct`, `counted` | /oncall |
| `learning_check_answered` | `when` (pre, post), `score` | City hub, district view |
| `challenge_viewed` | `challenge` (slug, or `list` for /challenges), `kind?`, `phase?` (upcoming, live, ended) | /challenges, /challenges/[slug] |
| `challenge_started` | `challenge`, `kind`, `attempt` (run number), `resumed` | Review challenge play page, on Start |
| `challenge_submitted` | `challenge`, `kind`, `score`, `max`, `ms`, `over` (past the time limit, not counted) | Review challenge play page. Mission and speedrun challenges are scored from the mission's own events (`phase_completed`) |
| `report_sent` | `page`, `has_attempt`, `signed_in` | Report a problem |
| `data_exported` | | Settings |
| `consent_set` | `analytics` (bool) | Consent banner, Settings |

Helpers for the mission-screen events live next to `track` in `analytics.ts` (`missionAbandoned`, `phaseTimed`, `energySpent`, `hintUsed`, `reviewCorrect`, `learningCheckAnswered`, `reportSent`). Badge, certificate, Daily Diff, Gauntlet and drill events are defined with those features.

## Admin dashboard (D1)

`/admin` (admins only, docs/LAUNCH.md) reads the gameplay side straight from D1 with aggregate SQL (`apps/web/lib/admin-stats.ts`): signups and active players per day for 30 days, weekly and 30-day actives (attempts, Daily Diff, Gauntlet, exams and challenge entries count as activity), the mission funnel per district in city order with median best score, Echo calls today, incidents, Daily Diff and Gauntlet participation, weekly challenge participation, waitlists and reports. It needs no analytics consent, so its counts are higher than PostHog's for the same steps. Weekly challenge standings and entries are in `challenge_entries`.

## Dashboards to build in PostHog

1. The funnel above, weekly, broken down by `ref`.
2. `review_correct` rate by `flaw_category` (target 40 to 80% per category; outside that, the flaw is too easy or too hard).
3. `phase_timed` median by mission and phase; `mission_abandoned` count by mission and phase.
4. `energy_spent` sum by action per mission.
5. Share-to-signup: `landing_viewed` with `ref` set, then `signup_completed`.
