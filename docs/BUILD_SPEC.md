# Underhood — Build Spec

Version 2026-12-02 · Owner: Mahmoud · Canonical copy: https://claude.ai/artifact/X35KT2QsRiv345zM8PZz3x

## Overview

Underhood is a browser game where developers restore a 3D city that an AI built and nobody understands, and in doing so learn the fundamentals and how to direct, review and verify AI-written code. The MVP is one district, **The Loop** (async and the event loop in JavaScript/TypeScript), with 9 missions.

**Pitch:** Your AI can only do what you've proven you can do yourself.

**Audience:** Junior to mid-level developers who code daily with AI assistants (Cursor, Claude Code, Copilot) and feel they ship code they couldn't write or explain. Secondary: engineering managers who onboard them.

**Product pillars (every feature must serve one):**

1. **See it** — the 3D city makes invisible runtime behavior visible.
2. **Own it** — no mission is mastered without an AI-free ownership check.
3. **Direct it** — the player learns to brief, review and verify an AI, not just consume it.

**How an agent should use this spec:** Build in the milestone order in the Build plan section. Treat the Design system tokens and Game systems data model as the source of truth. When something is unspecified, pick the simplest option that serves the three pillars and leave a `// SPEC-GAP:` comment describing the choice.

## Brand identity

The brand is a night-shift engineering crew working under the hood of a glowing city: calm, competent, a little wry, never cute.

**Name:** Underhood. From "under the hood", meaning the layer below the abstraction. Always one word, capital U. Domain targets: `underhood.dev`, then `playunderhood.com` as a fallback. (Availability not yet checked.)

**Tagline options:** "Know what's under the hood." · "Your AI can only do what you can."

**Voice:**

- Talks like a senior engineer pairing with you: direct, specific, short sentences.
- Praises the reasoning, not the player ("Good catch: that `await` was missing inside the loop").
- Never shames a mistake. Failures are "incidents", followed by a blameless postmortem.
- No AI-hype words ("magic", "10x", "revolutionary"), no emoji in UI copy.

**Logo direction:** A wordmark in the display font, with the "o" in "hood" drawn as a gear seen from above, or as an open circle cutting through the baseline (the part that sits "under"). Mono-color first; it must work at 16 px as a favicon using just the "U" mark.

**Echo (the AI character):** Not a humanoid. A floating, slowly rotating geometric core (an icosahedron) with a soft glow, drawn in the Echo violet.

- Its states are shown by motion and color, never by a face: idle (slow spin), thinking (fast inner pulse), confident (bright steady glow), offline (dims to gray and drops to the ground).
- Echo is deliberately overconfident. Its copy sounds sure even when it's wrong; the player's job is to notice.
- Echo speaks in a monospace speech panel, lowercase, terse ("done. patched the retry loop. ship it?").

### App icon

**Concept:** a hood and what's under it. An amber bar (the hood, the abstraction layer) sits over an amber U that cradles a glowing cyan cube (the runtime the player learns to see). It is the "U" of Underhood, and it carries the pitch without words: lift the hood, look at what's running.

![The Underhood icon at full size, small sizes and in the wordmark lockup](assets/icon-sheet.png)

**Files** (in `design/brand/`; copy into `apps/web/public/brand/`):

- `icon.svg`: the master, on a 512 grid. Use at 64 px and up.
- `icon-small.svg`: simplified for 48 px and below (no glow, the cube flattened to a diamond, thicker strokes). Always use this one at small sizes.
- `icon-maskable.svg` and `png/icon-maskable-192.png`, `png/icon-maskable-512.png`: full-bleed tile with the glyph at 78% so Android's mask never clips it.
- `icon-mono.svg`: one color (`currentColor`) for single-color uses such as a loading glyph or embossing.
- `favicon.ico` (16, 32, 48), `png/apple-touch-icon.png` (180), and `png/icon-{16…1024}.png`.

**Construction (512 grid):** tile `rx 112`, fill `bg.base`. Hood bar from x 96 to 416, y 104 to 148, fully rounded. U: stroke 56 with round caps, arms start at y 196, the bowl is a 92-radius arc centered at (256, 284). Core: a hexagon-outline cube, radius 46, centered at (256, 286), with faces `#A6E8FA` (top), `data.cyan` (left) and `#2C9DC4` (right). Light: a cyan radial glow behind the cube (35% at center, fading to 0 at radius 120) and a faint amber cone falling from the hood bar (16% to 0).

**Rules:**

- Amber and cyan are fixed in color uses. The mono version uses one color for all three parts.
- Clear space around the glyph equals the hood bar's height (44 units at 512).
- Always on the dark tile. On light surfaces, use the tile as is, never the glyph alone in amber.
- Lockup: icon + "Underhood" in Space Grotesk 600, `text.primary`, letter-spacing -0.02em; the icon's height is 1.5× the cap height, gap 0.5× the icon height.

**In the app:** Next.js file conventions: `app/icon.svg`, `app/apple-icon.png`, `app/favicon.ico`, plus `app/manifest.ts` listing the maskable PNGs with `theme_color` and `background_color` set to `#0B0E14`. The loading indicator is the icon's cube alone, rotating once every 6 s and pulsing while the sandbox boots (static under reduced motion).

## Design system

Underhood is dark-first: a city at night, lit by sodium-amber street lights (the brand), with Echo in violet and runtime data in cyan. Ship dark mode only for the MVP. Define everything below as CSS variables plus a Tailwind theme so the 3D scene and the UI read from the same tokens.

### Color tokens

| Token | Hex | Use |
| --- | --- | --- |
| `bg.base` | #0B0E14 | Page and 3D sky background |
| `bg.surface` | #121722 | Panels, editor background |
| `bg.raised` | #1A2130 | Cards, modals, hovered rows |
| `border.default` | #2A3344 | Panel and card borders |
| `text.primary` | #E6EAF2 | Body text |
| `text.secondary` | #9AA4B5 | Labels, captions |
| `text.muted` | #5F6B7F | Disabled, placeholders |
| `brand.amber` | #FFB547 | Primary buttons, XP, highlights, street lights |
| `echo.violet` | #8B7CFF | Everything Echo says or touches |
| `data.cyan` | #4CC9F0 | Runtime data in 3D: tasks, packets, values |
| `status.success` | #3DDC97 | Passed checks, healthy buildings |
| `status.warning` | #FF9F43 | Degraded systems, budget running low |
| `status.incident` | #FF5C5C | Failures, incidents, rejected patches |

Amber on `bg.base` and all text tokens on `bg.surface` must meet WCAG AA (4.5:1 for text). Never use color alone to carry state; pair it with an icon or label.

### Typography

| Role | Font | Size / line height | Weight |
| --- | --- | --- | --- |
| Display (titles, rank-ups) | Space Grotesk | 40/48, 28/36 | 600 |
| Heading | Space Grotesk | 20/28 | 600 |
| Body | Inter | 15/24 | 400 |
| Small / labels | Inter | 13/20 | 500 |
| Code, Echo speech | JetBrains Mono | 14/22 | 400 |

### Spacing, radius, elevation

- **Spacing:** 4 px base; use 4, 8, 12, 16, 24, 32, 48, 64.
- **Radius:** 6 px (inputs, chips), 10 px (cards, buttons), 16 px (modals, panels).
- **Elevation:** No drop shadows. Raise with `bg.raised` plus a 1 px `border.default`. Focus = 2 px `brand.amber` outline, 2 px offset.

### Motion

- Durations: 120 ms (hover, press), 200 ms (panels), 320 ms (modals, camera moves start), 800–1200 ms (camera flights between districts).
- Easing: `cubic-bezier(0.2, 0.8, 0.2, 1)` for UI; ease-in-out for camera.
- `prefers-reduced-motion`: disable camera flights (cut instead), keep 3D runtime animation but halve speed and drop particles.

### Component inventory (MVP)

- **Buttons:** primary (amber fill, dark text), secondary (outline), danger (incident red outline), ghost.
- **Echo panel:** violet-bordered panel with the Echo core icon, monospace text, typing animation, and action buttons (Approve / Reject / Ask why).
- **Code editor:** Monaco with a custom theme built from the tokens; diff view for Echo patches.
- **Mission HUD:** objective, Echo energy bar, timer (optional), step tracker.
- **License badge:** hexagon with the skill icon; locked (outline, muted), earned (amber fill), delegated (amber fill + violet ring).
- **Incident banner:** full-width red bar with a pulsing dot and "Trace it" action.
- **Toast, modal, tooltip, tabs, progress ring, rank chip.**

### Game UI kit

The game layer sits on top of the base components. It should feel like an engineer's control room, not an arcade: progress is shown with instruments (bars, gauges, status lights) rather than confetti.

| Element | Spec |
| --- | --- |
| Display XL (landing only) | Space Grotesk 600, 64/68, letter-spacing -0.02em. Steps down to 40/48 under 1024 px. |
| XP bar | 6 px tall, track `border.default`, fill `brand.amber`, radius 3. A gain animates over 600 ms and floats a `+N XP` label in JetBrains Mono 13 above the bar end. |
| Rank chip | 24 px tall, JetBrains Mono 11/16 uppercase, letter-spacing 0.08em, 1 px outline. Intern `text.secondary`, Builder `brand.amber`, Reviewer `data.cyan`, Architect `echo.violet`, Steward `status.success`. The rank name is always written out. |
| Top bar (signed-in, outside missions) | 56 px. Left: icon + wordmark (links to /city). Right: rank chip, XP bar (120 px wide) with `XP / next rank` in Inter 13, license count with the badge glyph, avatar menu (Profile, Settings, Sign out). |
| Mission node | Used in the district view and in mission lists. States: locked (muted outline + lock icon), available (amber outline, a soft 2 s light pulse), in progress (amber half-filled ring), passed (success check), mastered (amber fill + small star), incident (incident red with a pulsing dot). Every state has an icon and a text label, never color alone. |
| Phase stepper | 5 steps (Brief, Generate, Review, Deploy, Own it). Done = success check, current = amber ring with the label in `text.primary`, upcoming = muted. Connectors fill amber as phases complete. |
| Echo energy gauge | A segmented bar of 10 cells in `echo.violet`. Cells drain right to left with a 200 ms fade; under 30 it shifts to `status.warning` and says "Low energy". |
| Score breakdown (result screen) | Four rows (Brief, Review, Deploy, Ownership) that count up one after another, 400 ms each, then the total. Pass/Mastered stamp in Space Grotesk 28, outlined, rotated -4°. |
| Loading | The icon's cube alone, 24 or 48 px, slowly rotating. Skeletons are `bg.raised` blocks with no shimmer. |
| Errors | Framed as incidents. 404: "Incident 404: this street isn't on the map." 500: "Incident 500: something under the hood failed. We've logged it." Both with a "Back to the city" button and the request id in mono. |
| Toasts | Bottom-right, 360 px wide, `bg.raised`, a 3 px left border in the status color, auto-dismiss after 5 s except incidents. |

**Icons:** Lucide at 20 px, stroke 1.5, for UI. A custom set on the same 24 grid and stroke for the 6 districts and the 6 flaw categories (race condition, missing await, unhandled rejection, off-by-one, wrong API, other), so they sit next to Lucide without clashing.

**Sound (optional, off by default):** three short UI sounds only: patch approved, test pass, incident. A toggle in Settings.

### 3D art direction

- **Style:** Low-poly, flat-shaded, mostly matte dark geometry. Light comes from emissive materials (street lights, windows, data packets), with one bloom post-process pass. Think a model city seen at night, not a realistic one.
- **Camera:** Orbiting three-quarter view of the district; scroll to zoom, drag to orbit, clamped so the player can't go below the ground or lose the district. Missions fly the camera to the building involved.
- **Data is cyan, always:** a promise, a callback or a value in flight is a cyan glowing object. Errors turn it red and it shatters.
- **Performance budget:** 60 fps on an M1 MacBook Air and on a mid-range Windows laptop with integrated graphics. Under 150k triangles per district, under 8 MB of compressed assets (glTF + Draco/meshopt), at most 1 shadow-casting light.
- **Fallback:** If WebGL2 is unavailable or fps stays under 30 for 5 s, switch to a 2D diagram view of the same simulation.

## Screens & information architecture

The MVP has 9 screens; the Mission screen is where 80% of play happens, so build and polish it first. Desktop-first (min width 1280 px); on screens under 1024 px show a "best on desktop" page for missions and the intro; the Daily Diff is the phone surface.

| Route | Screen | Purpose | Key states |
| --- | --- | --- | --- |
| `/` | Landing | 3D city teaser behind the hero; one CTA: "Play the first mission" (no signup) | Default; WebGL fallback image |
| `/play/intro` | Intro mission | Mission 0, playable logged out; ends with "Save your progress" signup | In progress, complete |
| `/city` | City hub | 3D overview of all 6 districts; The Loop lit, others in fog with "Coming soon" | First visit (camera flyover), returning |
| `/city/loop` | District view | Each mission is a building; broken (dark, sparking), repaired (lit), incident (red, pulsing) | Mission locked / available / done / incident |
| `/mission/:id` | Mission | The core gameplay screen (layout below) | Booting sandbox, phases 1–5, Echo offline, error |
| `/mission/:id/result` | Mission result | Score breakdown, XP gained, license earned animation, next mission | Pass, pass with license, fail (retry) |
| `/incident/:id` | Incident trace | A past approved patch has failed; player picks the culprit from their history | Investigating, found, wrong guess |
| `/u/:handle` | Profile | Public, shareable: rank, license grid, review accuracy | Own (edit), public |
| `/settings` | Settings | Account, motion, sound, Echo text speed | — |
| /signin | Sign in | Returning players; the sign-in card on its own page | Default, link sent, error |
| /auth/verify | Magic link landing | Verifies the token, then routes to /welcome or back | Verifying, expired or used |
| /welcome | Welcome | Pick a handle, one optional question, start the shift | Handle available, taken, invalid |

### Mission screen layout

- **Top HUD (56 px):** mission title and district · phase stepper for the mission type (Assisted: Brief → Generate → Review → Deploy → Own it; Hunt adds Verify before Review; Outage replaces Review with Finish; Manual: Read → Code → Deploy → Own it) · Echo energy bar · exit.
- **Left, 55% width: 3D viewport.** Shows the building for this mission and its runtime simulation. Floating overlay buttons: replay simulation, slow-mo (0.25×), step, toggle labels.
- **Right, 45% width: work panel with three tabs.**
  1. **Brief:** mission objective, acceptance criteria, and the player's brief editor (structured: Goal, Constraints, Edge cases, Done when).
  2. **Code:** Monaco editor with the project files; diff view when Echo proposes a patch.
  3. **Echo:** Echo's speech panel and history for this mission.
- **Bottom drawer (collapsible, 200 px):** console output and test results; failing tests link to the line.
- The Deploy button runs the code in the sandbox and drives the 3D simulation from real execution events (see Technical architecture).

### Review gate (inside the Mission screen, phase 3)

- Echo's patch opens as a diff. The player can click any line to flag it.
- Verdict bar: **Approve** or **Reject**. Reject requires a reason: pick a flaw category (race condition, missing await, unhandled rejection, off-by-one, wrong API, other) and flag at least one line.
- No feedback is given at this point. Correctness is revealed only after Deploy, or later as an incident. This is deliberate.
- Echo shows a confidence number with every patch (the trust meter). It is unrelated to correctness; the result screen shows it next to the truth.
- **After a Reject, the player chooses:**
  1. **Fix it by hand** in the editor, then Deploy what they wrote. Free.
  2. **Re-brief Echo** (30 energy, Assisted and Hunt, signed-in only): back to Brief with the old brief prefilled; Echo serves a different patch (never the one just rejected), which goes through Review again. Only the first review of the run is scored.
  - **Prove it with a test** (optional): the player writes `proof.test.ts`. If it fails on Echo's patch and passes on what ships, the review earns +10 bonus points (capped at the review maximum).
- **Hunt, Verify step (before Review):** Echo's patch cites APIs as claims. The player marks each claim Exists or Made up, using the Docs tab (`content/docs.yaml`, real APIs only: "If it isn't listed, it doesn't exist.").

### Ownership check (phase 5)

- Echo visibly goes offline (dims, drops). The work panel switches to a focus view: 2–3 questions, no editor access to Echo.
- Question types: predict the console output order, explain why the fix works (short free text, graded by rubric), or "what breaks if line N is removed?" (multiple choice).

## Landing page

**Job of the page:** get a curious developer into mission 0 within 60 seconds. One primary action everywhere: **Play the first mission**, which goes to `/play/intro` with no signup. The only secondary action is "Sign in" for returning players.

**Rendering and performance:** the page is fully prerendered at build time and served as a static asset, so it costs no Worker CPU. The 3D hero mounts after first paint (client-only, lazy-loaded). Targets: LCP under 2.0 s on a mid-range phone on 4G, under 120 KB of gzipped JS before the 3D bundle loads, CLS under 0.05. A static WebP poster of the same scene shows first and stays if WebGL is unavailable, under reduced motion, or on screens under 1024 px.

**Layout grid:** 12 columns, max width 1200 px, 24 px gutters, 96 px vertical rhythm between sections (64 px under 1024 px).

**Visual reference:** the hero below is from a static mock (`design/mockups/landing.html`, with a full-page render in `design/mockups/landing-full.png`). It shows layout, type and color, not final art: the real hero is the live R3F scene.

![Landing page hero mock](assets/landing-hero.png)

| # | Section | Content and copy | Visual and interaction |
| --- | --- | --- | --- |
| 1 | Nav (64 px, sticky) | Icon + wordmark · How it works · The city · For teams · Sign in (ghost) · **Play free** (small primary) | Transparent over the hero; after 24 px of scroll it becomes `bg.base` at 80% with a backdrop blur and a 1 px bottom border. |
| 2 | Hero (full viewport, min 640 px) | Eyebrow in mono: `night shift · district 01: the loop`. H1 (Display XL): **"Your AI built the city. Can you keep it running?"** Sub (18/28, `text.secondary`): "Underhood is a game where you fix a city that an AI wrote and nobody reviewed. Learn to brief, review and verify AI code, and the fundamentals underneath it." CTA (large primary): **Play the first mission**. Under it in 13 px: "No signup. About 5 minutes. Runs in your browser." | Text on the left 6 columns. Behind and to the right, The Loop factory at night in a slow camera orbit: one building sparks and flickers, Echo's core floats above it. The scene is decorative: `aria-hidden`, paused when off-screen, no pointer capture. |
| 3 | The problem | Three short lines in mono, side by side: "You ship code you didn't write." · "Your reviewer is also an AI." · "At 2 a.m., it's still yours." | Thin amber rule above each line. No numbers or stats unless they come from a cited source. |
| 4 | How it works | Heading: "Every mission is a real shift." Five steps in a row: **Brief** ("Tell Echo what done means.") · **Generate** ("Echo writes the patch.") · **Review** ("Find what's wrong before it ships.") · **Deploy** ("Watch your code run in the city.") · **Own it** ("Echo goes offline. Prove you understand it.") | Sticky scroll: the left side lists the five steps, the right side shows a looping muted 6 s clip (WebM, under 600 KB each) of that phase in the Mission screen. The active step highlights in amber as it scrolls past. |
| 5 | Spot the bug (the hook) | Heading: "Echo says this is fine." Echo panel: `done. patched the retry loop. ship it?` followed by a 10-line diff with one subtle flaw (a retry loop with no cap). Prompt: "Click the line you wouldn't ship." | Runs fully in the browser, no backend. Right line: the line turns amber and a 2-line explanation appears, then the CTA "There are 9 more like this. Play the first mission". Wrong line: "Not that one. Try again" (up to 2 tries, then reveal). Fires `spot_the_bug_answered`. |
| 6 | Delegation licenses | Heading: "Your AI can only do what you've proven you can do." Three lines on manual proof, earning a license and delegating it. | A row of license badges in their three states (locked, earned, delegated) with labels. Hovering a badge shows the skill name and how it's earned. |
| 7 | The city | Heading: "Six districts. One is open." Cards for The Loop (open, lit) and the five others (in fog, "Coming soon"), each with its one-line subject from the Overview. | A horizontal row of 6 cards with the district icons. The Loop card links to the CTA. |
| 8 | For teams | "Onboarding juniors who grew up with AI? Join the teams waitlist." Work email field + "Join waitlist". | Turnstile check, stored in the D1 `waitlist` table. Success: "You're on the list. We'll write when team accounts open." |
| 9 | Final CTA | "The city's still running. For now." + the primary CTA again. | A dark skyline strip with a few lit windows, as a static image. |
| 10 | Footer | Icon · Privacy · Terms · Contact · "Made for engineers who want to know what's under the hood." | 13 px, `text.secondary`. |

**Under 1024 px:** sections stack, the hero uses the poster image, and the main CTA becomes "Play on desktop" with a "Copy link" button, since gameplay is desktop-only.

**SEO and sharing:** title "Underhood: learn to review AI code by fixing a city", a 155-character meta description, a static OG image (1200×630, the icon, the H1 and the night skyline), canonical URL, and `robots` allowing all public pages including `/u/:handle`.

**Analytics events:** `landing_viewed`, `cta_clicked { location }`, `spot_the_bug_answered { correct, tries }`, `waitlist_joined`.

## Sign-up and onboarding flow

**Principles:** play first, and ask for an account only when there's something to lose. No passwords: sign-in is a GitHub OAuth or an emailed magic link. That removes password resets and breaches, and it keeps every auth request far under the Workers Free plan's 10 ms CPU limit (password hashing alone would exceed it). Progress made before signing up lives in the browser and is merged into the account on sign-up, so no database rows are written for anonymous visitors.

| Step | Where | What happens | Edge cases |
| --- | --- | --- | --- |
| 0. Guest play | `/play/intro` | A guest id (UUID) is created in `localStorage`. The attempt (brief, verdict, test results, answers) is saved in IndexedDB (`underhood-guest`) after each phase. Mission 0's patch variants and rubric ship in a public bundle, since the intro has no secrets worth protecting. | Clearing storage loses guest progress; that's acceptable for one 5-minute mission. |
| 1. Save prompt | Mission 0 result screen | After the score animation, a **Save your shift** card slides in over the right side of the result screen. Copy: "Save your shift. Your score, XP and your first step toward a license stay with you." Buttons: **Continue with GitHub**, or an email field + **Email me a sign-in link**. A "Later" link dismisses it. | Dismissed: show a slim reminder bar in the city hub ("Progress not saved. Save it"). Guests can't start mission 1; the mission node opens the same card. |
| 2a. GitHub | Redirect, no popup | OAuth redirect to GitHub, back to `/api/auth/callback/github`, then to `/welcome`. Scope: `read:user` and `user:email` only. | Denied or failed: back to the card with "GitHub didn't sign you in. Try again or use email." |
| 2b. Email | Same card | Turnstile runs invisibly on submit. The card switches to **Check your inbox**: the address in mono, "The link works for 15 minutes," a **Resend** button that unlocks after 30 s, and "Use a different email". | Max 3 links per email per hour and 10 per IP per hour. Unknown or new email both get the same message (no account probing). |
| 3. Magic link | `/auth/verify?token=…` | Single-use token, 15-minute lifetime. Signs in on whatever device opens it, then goes to `/welcome` (new account) or back to where they were (returning). | Expired or used: "That link has expired. Send a new one" with the email card. |
| 4. Guest merge | Server, on first sign-in | The guest snapshot is uploaded with the sign-in request (with the email request for 2b, or before the redirect for 2a) and stored in `guest_imports`, keyed by guest id. On the first session it's validated and turned into a real attempt: the server recomputes brief tier and review scores from its own content; only test results are taken from the client. XP and the mission 0 completion are applied once (idempotent on guest id). | So opening the magic link on another device still keeps progress. Snapshots older than 7 days are deleted by the next sign-in that touches the table. |
| 5. Welcome | `/welcome` | One screen, one card: pick a **handle** (prefilled from the GitHub login or the email's local part; 3–20 chars, `a–z 0–9 -`, unique, checked live after a 300 ms pause, with suggestions if taken). One optional question: "How do you use AI for code today?" (Daily in my editor · Sometimes · Rarely). Button: **Start your shift**. | Reserved handles (admin, api, settings, etc.) are rejected with a suggestion. |
| 6. First city visit | `/city` | Camera flyover over the 6 districts (8 s, skippable with any key), landing on The Loop with mission 1 pulsing. A single coach mark: "Mission 1 is a Manual mission. Echo is locked, and that's the point." | Reduced motion: a cut instead of the flyover. |

![Sign-up flow mock](assets/signup-flow.png)

Mock source: `design/mockups/signup.html`.

**Returning players:** `/signin` shows the same card on its own page, titled "Back on shift". A signed-in visitor to `/` sees "Continue" in place of "Play free", linking to their next mission.

**Sign-in card spec:** 440 px wide, `bg.raised`, radius 16, padding 32, 1 px `border.default`. Title in Display 28/36. The GitHub button is full width, 48 px, `bg.surface` with the GitHub mark. Then an "or" divider, a 48 px email input and the primary amber button. Legal line in 13 px: "By continuing you agree to the Terms and Privacy Policy." Focus moves to the email input when the card opens; Esc closes it when it's dismissible.

**Sessions:** Better Auth with an httpOnly, Secure, SameSite=Lax cookie, a 30-day rolling expiry, and a 5-minute signed cookie cache so most requests don't read the session from D1. Settings has Sign out, Sign out everywhere and Delete account (hard delete of the user's rows, with a typed confirmation).

**Email:** one transactional template, "Your Underhood sign-in link": dark background, the icon, one amber button, the link as plain text below it, and a plain-text version. Sent through Resend from a no-reply address on the product's domain (with SPF and DKIM set up).

**Analytics events:** `signup_prompt_shown { trigger }`, `signup_method_chosen { github | email }`, `magic_link_sent`, `signup_completed { method }`, `guest_merged`, `welcome_completed { ai_usage }`.

## Game systems

Echo does not generate code live: every patch Echo can propose is pre-authored, and the player's brief picks which one they get. This keeps grading deterministic and makes every flaw testable. Claude (Haiku 5.5, the lowest-cost current model) does the rest of the AI work: it grades every brief and written answer against its rubric by meaning rather than keywords, and it writes Echo's live answers to "Ask why" about the exact patch the player has.

### Missions are declarative, and span the life-cycle

Every mission states its problem as a spec, never as instructions: a `context` paragraph of facts, the life-cycle `stages` it exercises (requirements, design, implementation, testing, review, release, operations), `requirements` written as Given / When / Then with a stage each, `constraints` and `nonGoals`. The player sees the spec on the Brief tab; the grader and Echo get it as context.

Beyond code, ownership checks can ask the player to write a life-cycle artifact (`kind: write`): requirements, a design note, a test plan, a review comment, a rollout plan, a runbook, a postmortem or a commit message. Each has a rubric and an optional outline; Claude grades it on what it says, in any format, and the result screen shows a note per rubric item.

### Mission types

| Type | Echo | What the player proves |
| --- | --- | --- |
| Manual | Locked | They can do the skill unaided. Only mission type that grants a license. |
| Assisted | Available | They can brief and review. Main mission type. |
| Outage | Goes offline at a scripted step | They can finish what Echo started. |
| Hunt | Available, cites a fake API | They verify claims against docs before trusting them. |

### Tests: acceptance and hidden detectors

Each mission has two test sets.

- **Acceptance tests** (`tests`) are visible and released at Deploy. Every patch variant, flawed or clean, passes them; they are the contract, not the review. At least 2 per mission.
- **Detectors** (`detectors`, in a `*.checks.test.ts` file) are hidden. The client runs them at Deploy on what ships, after the verdict is locked, and never shows them. They decide which flaws shipped.
- **What ships is what fires:** an incident is scheduled from the detectors that failed on the deployed code, plus the served variant's flaws if it was approved. Rejecting a flawed patch and shipping it unfixed still fires.
- CI (`content-check`): the solution passes both sets; every variant passes acceptance; each variant flaw is caught by a detector; clean variants pass detectors; an Outage hand-over fails acceptance; no test is in both sets.

### How Echo's patch is chosen

1. The player writes a brief in four fields: Goal, Constraints, Edge cases, Done when.
2. The brief is scored 0–100 against the mission's hidden rubric: a list of edge cases and constraints the mission cares about (e.g. "handles rejection", "limits concurrency to 3"). Scoring is keyword/concept matching plus an LLM rubric grader.
   - **Anti-gaming:** the player sees only how many items were covered ("2 of 4"), never which. Each field is capped at 400 characters. A brief that reads as a keyword list scores below the mid tier (keyword fallback) and is treated as covering nothing (Claude grader). Feedback speaks to clarity and never names rubric items.
   - Mission 0 prefills a draft brief, and offers "Skip, let Echo guess" (scores 0, low-tier patch).
3. The score maps to a tier: low (0–39), mid (40–74), high (75–100). Each mission has 1–3 authored patch variants per tier. Lower tiers carry more flaws.
4. A high-tier patch can still carry one subtle flaw. A good brief reduces risk; it never removes the need to review.
5. **Retries:** the server prefers a variant this player has not been served (across runs and re-briefs). When every variant has been seen, one is reused, and the run can pass but not be Mastered.
6. **Adaptive Echo:** among candidates, variants are weighted toward the flaw categories this player has missed in past reviews (weight 1 + misses).
7. After completion (if nothing is pending), the **Brief replay** shows the patch this brief got beside the one a full brief gets.

### Scoring per mission (100 points, weights per type)

| Part | Assisted | Hunt | Outage | Manual | How |
| --- | --- | --- | --- | --- | --- |
| Brief | 20 | 15 | 20 | — | Rubric coverage × weight |
| Verify | — | 10 | — | — | Share of Echo's API claims called right |
| Review | 35 | 30 | — | — | Verdict 20 + flaw category 10 + line 5 (+10 proof bonus), out of 35, scaled |
| Finish | — | — | 35 | — | Share of hidden detectors passing on the finished code |
| Deploy | 15 | 15 | 15 | 40 | All acceptance tests pass |
| Ownership | 30 | 30 | 30 | 60 | Average of 2–3 questions |

- **Passed:** total ≥ 60. **Mastered:** total ≥ 80, ownership ≥ 80% of its weight, and a fresh (unseen) variant.
- XP = total score + unused Echo energy × 0.2.
- **Pending parts:** an approved review (and a Hunt's verify with it) and an Outage's finish are judged by production. They count in full and are shown as "pending · settles in production"; the flaw reveal and brief replay are withheld. If what shipped fires an incident, the real points replace them and the difference comes off XP. A correct trace returns half of what the review lost.

### Echo energy

Each assisted mission starts with 100 energy. Generate a patch costs 30, "Ask why" on a line 10, a hint 20. Running out disables Echo for the rest of the mission. Leftover energy converts to bonus XP, so using Echo only where it helps is rewarded.

### Delegation licenses

- Each license maps to one skill (e.g. `promise-all-vs-allsettled`, `bounded-concurrency`) and one Manual proof mission.
- Earned by mastering the proof mission. Once earned, later missions with an ownership question tagged with that skill (`skill:`) show it as delegated: Echo answers it and the player gets full credit, and the license badge shows the "delegated" violet ring. Every mission keeps at least 2 questions without a skill tag, and every license has at least one later delegatable question (build check).
- A license can be lost: if a delegated skill causes an incident and the player fails the trace, the license drops back to "earned" until re-proven.

### Delayed consequences (incidents)

- Shipping code whose hidden detectors fail schedules a consequence (see Tests above). It fires after the player completes 2 more missions (configurable per flaw: 1–3).
- When it fires, the relevant building turns red in the city and the player is routed to `/incident/:id` before their next mission.
- The player picks which past patch caused it from their last 5 shipped patches, approved or rejected (rejected ones are decoys), topped up with hand-written shifts so there are always at least 4 suspects once the history allows. Then they name the flaw category. Correct trace returns 50% of the review points they lost and grants the "Postmortem" mark on the mission. Wrong trace shows the answer and explains it.

### Levels and ranks

60 levels (`packages/game/src/levels.ts`). The XP step to the next level is 55 + 8n + 0.55n², rounded to 5: level 10 is at 1,020 XP, 25 at 6,420, 40 at 19,695. The Loop (about 1,000–1,400 XP) lands a player around level 10–12, so early sessions keep producing level-ups.

Ranks are titles over level ranges, and the higher ones are gated, so XP alone can't buy them:

| Rank | Levels | Gate |
| --- | --- | --- |
| Intern | 1–9 | — |
| Builder | 10–24 | — |
| Reviewer | 25–39 | 1 district certificate and 80% review accuracy over the last 50 verdicts (counts after 20) |
| Architect | 40–54 | 3 certificates |
| Steward | 55–60 | All 6 certificates and no missed incident trace in the last 20 missions |

Past a gate, the displayed level stops at the top of the allowed rank and the top bar shows what the next rank needs. `checkBadges` keeps `user.rank` in step with the gated rank.

### Badges and certificates

- **Badges** are content (`content/badges.yaml`, 21 in the MVP) in five tiers drawn as hexagon frames: Field (steel), Commendation (amber), Distinction (cyan glow), Legend (violet ring) and Hidden ("???" until earned). Rules are pure (`apps/web/lib/badge-rules.ts`); `checkBadges(userId)` runs after every server-scored event (mission, trace, postmortem, Daily Diff, Gauntlet, drills, exam), never throws, and returns the ids newly earned. The result screen shows them. Rarity ("x% of players") appears once there are 20 players.
- **Certificates:** passing a district exam issues `UH-LOOP-2026-7F3K` (Crockford base32 tail). `/verify/:id` is public, cached 5 minutes and purged on issue or revoke; it tolerates lowercase and O/I/L typos.
- **Sharing:** badge, license and certificate pages (`/u/:handle/badge/:id`, `/u/:handle/license/:slug`) with prebuilt OG images, X and LinkedIn share links (`?ref=badge`, counted as `first_ref` on later events), "Add to LinkedIn profile" for certificates, and a downloadable card PNG. Pages 404 unless the holder has earned the item.

### Flaw library

A flaw is a reusable, testable defect pattern. Every flaw has: an id, a category, a short explanation shown after reveal, a mutation (how it's applied to correct code), and detector tests that fail when it's present. Patch variants reference flaw ids. New missions should reuse flaws before inventing new ones.

### Short modes

- **Daily Diff (`/daily`, works on phones):** one snippet a day (UTC), the same for everyone: tap the flawed line, then name the category. Puzzles are authored snippets in `content/puzzles/` with flaw-library mutations applied at content build time (both versions must parse), plus single-flaw mission variants. Share text, day streak (days played). Puzzle #1 is 2026-12-01. It is the mobile surface: under 1024 px the landing CTA offers it, and `/play/intro` and `/mission/*` show "best on desktop".
- **Review Gauntlet (`/gauntlet`):** 3 minutes, as many snippets as possible, clean ones mixed in. Timed runs go on a leaderboard (best run per player); untimed runs don't. 10 starts per player per day.
- **Order drills (`/drills`):** generated event-loop puzzles (predict the log order), three levels, seeded and checked against the real sandbox in CI. Stats per player.
- **The Loop certificate exam (`/exam/loop`):** 30 minutes: 8 drills (40), 6 patch reviews (40, 1–3 of them clean), one incident trace (20). Pass at 80 (merit 88, distinction 95) issues a certificate with a public `/verify/:id` page. 7-day retake lock; results show section totals only.

### Data model (D1, Drizzle)

| Table | Key columns |
| --- | --- |
| `users` | id, handle, email, xp, rank, created\_at |
| `districts` | id, slug, name, sort\_order, is\_open |
| `missions` | id, district\_id, slug, sort\_order, type, title, objective, starter\_files (jsonb), tests (jsonb), brief\_rubric (jsonb), ownership\_questions (jsonb), license\_id (nullable) |
| `flaws` | id, category, title, explanation, mutation (jsonb), detector\_tests (jsonb), default\_delay\_missions |
| `patch_variants` | id, mission\_id, tier, diff, flaw\_ids (int\[\]), echo\_message |
| `attempts` | id, user\_id, mission\_id, phase, brief (jsonb), brief\_score, patch\_variant\_id, verdict, flagged\_lines, reject\_category, tests\_passed, ownership\_score, energy\_used, total\_score, status, completed\_at |
| `licenses` | id, slug, name, district\_id, proof\_mission\_id |
| `user_licenses` | user\_id, license\_id, state (earned \| delegated), earned\_at |
| `consequences` | id, user\_id, attempt\_id, flaw\_id, fire\_after\_completions, status (scheduled \| fired \| traced \| missed), fired\_at, resolved\_at |

**What lives in D1:** only per-user data. Districts, missions, flaws, patch variants and licenses are content: they live as versioned YAML/TS files under `content/`, are validated and compiled into `packages/content` at build time, and the table above still defines their fields, now as the content schema with string ids. No content-editing UI in the MVP.

**D1 specifics:**

- `users` is Better Auth's `user` table with `handle`, `xp`, `rank`, `completed_count` and `ai_usage` added as extra fields. Better Auth also owns `session`, `account` and `verification`.
- Two extra tables: `guest_imports` (guest\_id, user\_id nullable, snapshot, created\_at) and `waitlist` (email, created\_at).
- SQLite types: `jsonb` columns become `text` with Drizzle's `mode: 'json'`, `int[]` becomes JSON text, timestamps are `integer` (Unix ms), ids are text (UUIDv7 for rows, slugs for content).
- Indexes: `users(handle)` unique, `attempts(user_id, mission_id)`, `user_licenses(user_id)`, `consequences(user_id, status)`.
- Multi-row writes (completing an attempt, firing consequences, awarding a license) go through `db.batch()` so they apply together.

## Retention, privacy and launch

- **Email (opt-in, Settings):** an incident email when one fires, and a weekly on-call digest. Both run on Workers Cron Triggers (`custom-worker.ts`): hourly incidents (2 per run, skipping incidents older than 7 days) and a daily digest pass (15 per run, at most one per player per ISO week) to stay under Resend's free cap.
- **On-call (`/oncall`):** a weekly trace built from the player's own past patches; no XP, a running accuracy in settings.
- **Written postmortem:** after a trace, the player can write one (3 rubric items, graded by Claude, keyword fallback); it shows on the public profile.
- **District waitlist:** the next closed district (The Harbor) takes sign-ups; the teams waitlist asks team size and role.
- **Learning check:** the same 5 questions before mission 1 and after mission 8, graded in the browser; the change in score is the learning metric (`docs/ANALYTICS.md`).
- **Privacy:** cookieless analytics by default (session id only, no person profile, no query strings); a consent banner unlocks a persistent id. Privacy and Terms pages (drafts pending legal review), data export (`GET /api/me/export`), account delete covering every table.
- **Report a problem:** a button on every screen but the landing page; it attaches the page (no query string) and the current attempt.
- **Accessibility:** reduced motion, sound, Echo text speed, timers off (Daily, Gauntlet, exam countdowns), screen-reader mode for the editor, and text labels on every error in the simulation log.
- **Launch:** `docs/LAUNCH.md` lists the human-only steps (legal review, support email, domain, paid Resend, PostHog IP discard and billing cap, Anthropic spend limit, DPAs, cron check on staging, closed beta).

## Technical architecture

Underhood runs on Cloudflare's free Workers plan: one Next.js app deployed to Workers with the OpenNext adapter, D1 for data, Claude (through the Anthropic API) for grading and Echo, and static assets for everything heavy. Player code never runs on a server. It runs in a Web Worker inside the player's own browser tab, and the server only scores attempts and stores progress.

![Where Underhood runs: browser, Cloudflare, two outside services](assets/architecture.png)

The browser does all the heavy work (editor, sandbox, 3D), and static files are free to serve. The Worker only handles small JSON requests, which is what keeps the app inside the free plan's 10 ms CPU budget per request.

### Stack

| Layer | Choice | Note |
| --- | --- | --- |
| Web app and API | Next.js (App Router, latest version OpenNext supports), TypeScript, Tailwind | Deployed with `@opennextjs/cloudflare` on the Node.js runtime (not Edge). The API is Route Handlers under `app/api`; there is no separate server. |
| Hosting | Cloudflare Workers (Free) + Workers Static Assets | Static asset requests are free and don't count toward the daily request limit. |
| Database | Cloudflare D1 (SQLite) + Drizzle ORM (`drizzle-orm/d1`) | Migrations generated by `drizzle-kit`, applied with `wrangler d1 migrations apply`. |
| Content | `packages/content`: YAML/TS in `content/`, validated with Zod and compiled to typed modules at build | Missions, flaws, patch variants and rubrics are not in the database. Server-only parts (rubrics, flaw ids per variant) never reach the client bundle. |
| Auth | Better Auth with its Drizzle adapter on D1: magic link + GitHub OAuth | No passwords (see the Sign-up section). |
| Email | Resend (free tier) | Magic links only. |
| Bot protection | Cloudflare Turnstile | On the email sign-in and waitlist forms. |
| AI | Claude Haiku 5.5 (`claude-haiku-5-5`, $0.10 / $0.50 per million tokens) with the Anthropic SDK, optionally through AI Gateway | Grading uses structured output behind one interface, `grade(rubric, answer, task)`. Echo's replies use the same model. The model is set in `apps/web/lib/claude.ts` only. |
| Sandbox | `packages/sandbox`: a module Web Worker, `sucrase` for TS, and a small test runner with a Vitest-compatible API | Replaces WebContainers: no commercial license cost, no cross-origin isolation headers, and it boots in milliseconds. The Loop needs no Node APIs. |
| 3D | React Three Fiber, drei, postprocessing (bloom only) | Client-only (`next/dynamic` with `ssr: false`). glTF with Draco or meshopt, served as static assets. |
| Editor | Monaco, self-hosted from static assets | Client-only; custom theme from the tokens. |
| Analytics | PostHog Cloud (free tier) | Events listed in each section and in the Build plan. |
| Errors and logs | Workers Logs (free tier) and Sentry's free plan for client errors | `wrangler tail` for live debugging. |
| CI/CD | GitHub Actions + `wrangler` | Every PR gets a preview URL; `main` deploys to production. |

**The only cost** is a custom domain registration. Until then the app runs on a free `*.workers.dev` subdomain.

### Free-plan budget

Design to these limits from day one. Cloudflare's docs were checked on 2026-12-02; re-check them before launch.

| Limit (Workers Free) | Value | How Underhood stays under it |
| --- | --- | --- |
| Worker requests | 100,000 per day | Pages are prerendered and served as static assets. A mission makes about 8 API calls (one per phase plus result), so this is roughly 10,000 missions a day. No Next.js middleware, since it would run on every request. |
| CPU time per request | 10 ms (waiting on D1, fetch or AI doesn't count) | No password hashing, no server-side 3D or image generation, thin handlers, and a session cookie cache. Check CPU time per route in the Workers dashboard after every milestone. If a route consistently needs more, the fallback is the $5/month Workers Paid plan, not a redesign. |
| Memory | 128 MB per isolate | No large in-memory content; compiled content stays small. |
| Subrequests | 50 per request | Each handler makes at most 3 (D1, AI, email). |
| Worker size | Conflicting docs: Cloudflare's limits page says 64 MiB uncompressed with no compressed limit; OpenNext's docs still say 3 MiB compressed on Free | Check with `wrangler deploy --dry-run` in M0 and add a CI check. Monaco, 3D and the sandbox are client-only and never in the server bundle. |
| D1 | 5M rows read and 100k rows written per day, 5 GB storage. Enforced since 2026-09-01: queries fail until midnight UTC once a limit is hit | Content isn't in D1. Every lookup column is indexed. A mission writes at most about 6 rows. Anonymous visitors write nothing. |
| KV | 1,000 writes per day | Not used in the MVP (too few writes for sessions or progress). |
| Static assets | 20,000 files, 25 MiB per file | Well within for one district. |
| Claude API (paid, not Cloudflare) | About $0.0003 per grading call | Cap Claude at 80 calls per user per day (grading and Echo together); past that, without a key, or on any error, grading uses keyword matching and Echo its canned lines. |
| Resend | Free-tier daily cap | Turnstile and per-email and per-IP limits on magic links. |

### Rendering per route

| Route | Rendering | Data |
| --- | --- | --- |
| `/`, `/signin`, `/welcome` | Static (prerendered) | Client calls `/api/me` only if a session cookie exists. |
| `/play/intro` | Static | Mission 0 runs fully client-side from a public bundle. |
| `/city`, `/city/loop`, `/mission/:id`, `/mission/:id/result`, `/incident/:id`, `/settings` | Static shell | Client fetches from the API. |
| `/u/:handle` | Server-rendered, cached at the edge for 5 minutes with the Cache API | One D1 read per cache miss. |

### API (Route Handlers)

All JSON, validated with Zod, authenticated with the session cookie, and rate-limited per user. The client never sends a score: it sends what the player did, and the server computes the score from its own copy of the content.

| Method and path | Purpose |
| --- | --- |
| `GET /api/me` | User, rank, XP, licenses, progress per mission, pending incidents. |
| `POST /api/attempts` `{ missionId }` | Starts an attempt; returns the starter files, objective and acceptance criteria. |
| `POST /api/attempts/:id/brief` `{ goal, constraints, edgeCases, doneWhen }` | Grades the brief (fields ≤ 400 chars), picks the patch variant, returns `{ briefScore, coveredCount, rubricSize, feedback, phase, patch: { files, echoMessage, confidence, claims[] } }`. Never returns flaw ids, rubric items or which claims are real. |
| `POST /api/attempts/:id/verify` `{ claims: [{ id, real }] }` | Hunt: records the claim calls, moves to Review. |
| `POST /api/attempts/:id/rebrief` | After a Reject (Assisted/Hunt): back to Brief for a new patch; costs 30 energy at the next brief. |
| `POST /api/attempts/:id/review` `{ verdict, category?, lines[] }` | Records the verdict. Returns nothing about correctness. |
| `GET /api/attempts/:id/tests` | `{ tests, checks }`: acceptance tests and hidden detectors, released only at Deploy (after the verdict is locked). |
| `POST /api/attempts/:id/deploy` `{ results[], checks[], proof? }` | Records acceptance and detector results (trusted in the MVP) and works out which flaws shipped. |
| `GET /api/attempts/:id/ownership` | The ownership questions. |
| `POST /api/attempts/:id/ownership` `{ answers[] }` | Grades the answers and completes the attempt: returns the score breakdown, XP, any license earned and any incident that just fired. |
| `POST /api/incidents/:id/trace` `{ attemptId, category }` | Scores an incident trace. |
| `POST /api/guest/import` `{ guestId, snapshot }` | Stores the guest snapshot for the merge. |
| `GET /api/handles/:handle` | Handle availability for the welcome screen. |
| `PATCH /api/me` `{ handle?, aiUsage?, settings? }` | Welcome screen and Settings. |
| `POST /api/waitlist` `{ email, turnstileToken }` | Teams waitlist. |
| `/api/auth/*` | Better Auth (magic link, GitHub OAuth, session, sign-out). |

### Sandbox and the trace protocol

- `packages/sandbox` runs each Deploy in a fresh module Web Worker and terminates it afterwards. Terminating the worker is the hard stop at 10 s.
- Before any player code runs, the worker removes `fetch`, `XMLHttpRequest`, `WebSocket`, `importScripts` and `indexedDB` from its global scope, then installs the fake `api` module and the test runner. Player code runs only in the player's own tab, so the risk is limited to their own session.
- TypeScript is stripped with `sucrase`, and imports are rewritten to a tiny in-memory module registry (at most 3 files per mission, per the authoring notes).
- The test runner implements the subset the missions use: `describe`, `it`/`test`, `expect` (`toBe`, `toEqual`, `toThrow`, `resolves`, `rejects`, `toHaveBeenCalledTimes`) and `vi.fn`. It reports per-test results to the bottom drawer.
- The fake `api` module runs on a scaled clock (×0.01), so a "slow" 2 s request takes 20 ms and missions stay fast while timing order is preserved.
- A runtime shim patches `setTimeout`, `setInterval`, `queueMicrotask` and `Promise`, and a source transform wraps `await` points. Each emits a trace event: `{ seq, t, type, queue, id, parentId?, label }`, where `type` is one of `task.enqueue`, `task.start`, `task.end`, `promise.create`, `promise.resolve`, `promise.reject`, `log`, `error`, and `queue` is `stack`, `micro` or `macro`.
- Events go to the page with `postMessage`. `packages/sim` turns the full list into a timeline the scene plays back, so replay, 0.25× slow-motion and step-through work without re-running the code.
- A run is capped at 5,000 events and 10 s; past that it stops and shows "the loop never finished", which is itself the lesson in mission 8.
- Later districts that need Node (for example The Harbor's HTTP servers) can add WebContainers behind the same sandbox interface. That is when its commercial license and the cross-origin isolation headers become relevant.

### Grading and consequences

- The server always knows which patch variant it served and which flaws that variant holds, so review verdicts and flaw categories are scored server-side.
- Test results come from the browser and are trusted in the MVP. Known gap: a determined player can fake them. Acceptable until there are leaderboards.
- Briefs, free-text answers and written artifacts are graded inside the request: the handler sends Claude the task, the mission spec, the rubric and the answer, and gets back structured output `{ items: [{ id, covered, note }], feedback }`, with an 8 s timeout. Free-text questions are graded in parallel. Claude's verdict is authoritative (keyword stuffing doesn't fool it); the answer is treated as untrusted text. On timeout, refusal, error, no API key or a used-up daily cap, grading falls back to keyword matching, so a mission never blocks. With `CF_ACCOUNT_ID` set, calls go through AI Gateway, which caches identical gradings.
- Consequences need no timers: when an attempt completes, the handler increments the user's completion count and fires any scheduled consequence whose threshold is reached, in the same D1 batch. The client checks `GET /api/me` for fired incidents on navigation.

### Deployment

- **wrangler config** (`apps/web/wrangler.jsonc`): `main` is the OpenNext worker output, `compatibility_flags: ["nodejs_compat"]` with a recent `compatibility_date` (follow the OpenNext get-started guide for current values), an `assets` binding, a `DB` D1 binding and an `AI` binding.
- **Secrets** (set with `wrangler secret put`, never committed): `BETTER_AUTH_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY`. Public keys (`NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`) go in vars.
- **Environments:** `production` and `preview`, each with its own D1 database and its own GitHub OAuth app (callback URLs differ).
- **Pipeline:** on each PR, GitHub Actions runs typecheck, lint, unit tests, the content check (every flaw has a detector test and every patch variant's flaws are caught), sandbox tests in headless Chromium, and the bundle-size check, then uploads a preview version with `wrangler versions upload` and posts the preview URL. On `main`: apply D1 migrations to production, then `wrangler deploy`.
- **Local development:** `pnpm dev` runs `next dev` with OpenNext's dev bindings against a local D1; `pnpm preview` runs the built worker in `workerd` to catch runtime differences before pushing.
- **Backups:** D1 Time Travel for point-in-time restore. Before any destructive migration, export the database with `wrangler d1 export`.

## MVP content: The Loop

The Loop ships with 12 missions (0–11) in JavaScript/TypeScript, granting 3 delegation licenses. Missions 9–11 move past the code itself into the rest of the life-cycle: requirements and design, release, and operations. The district's 3D centerpiece is a factory: a call stack tower, a microtask conveyor and a macrotask conveyor feeding one worker arm (the single thread). Every mission's simulation runs on that same factory.

| # | Title | Type | Skill taught | 3D moment | Flaws or license |
| --- | --- | --- | --- | --- | --- |
| 0 | First Shift | Assisted (tutorial) | `await` basics, the full mission loop | A profile request leaves the factory and the screen renders before it returns | Flaw: missing await |
| 1 | The Order of Things | Manual | Sync vs microtask vs macrotask order | Items drop onto the two conveyors; the player predicts the order the arm picks them | License: `event-loop-order` |
| 2 | Forgotten Await | Assisted | `async` inside `forEach` doesn't wait | Five packages leave at once and the "all done" light turns on before any arrive | Flaw: async forEach |
| 3 | All or Nothing | Manual | `Promise.all` vs `allSettled` for a 4-widget dashboard | One widget's packet shatters red and takes the whole batch down with it | License: `promise-combinators` |
| 4 | The Silent Failure | Hunt | Verifying APIs; unhandled rejections | Echo calls `Promise.delay()` (doesn't exist); an error falls off the conveyor unseen | Flaws: fake API, swallowed error |
| 5 | Rush Hour | Manual | Bounded concurrency (50 jobs, max 3 at once) | Without a limit, 50 trucks jam the gate; with it, three lanes flow | License: `bounded-concurrency` |
| 6 | Double Charge | Assisted | Race condition in read-modify-write | Two requests read the same balance tile and both write; the counter shows the wrong total | Flaw: read-modify-write race |
| 7 | Retry Storm | Outage | Retry with exponential backoff, jitter and a cap | Echo goes offline halfway; without backoff, retries flood the gate in sync | Flaws: retry without cap, no jitter |
| 8 | Blocking the Loop | Assisted | CPU-heavy sync work freezes the event loop; chunking | The worker arm freezes and every conveyor backs up until the work is split | Flaw: sync loop on main thread |
| 9 | Spec First | Assisted | Requirements and design before code: sharing in-flight requests | Dozens of identical requests pile up at the config gate until they share one truck | Flaws: cache that never lets go, failure that sticks. Writes requirements and a design note |
| 10 | Dark Launch | Assisted | Release: feature flag, timeout and fallback | The new quote line lights up beside the old one; a hung request is routed back to the old line | Flaws: flag that doesn't switch off, no timeout. Writes a rollout plan |
| 11 | After the Storm | Manual (finale) | Operations: isolate failures, log them, summarise the run | One failed route no longer stops the night batch; each failure prints on the board | Writes a blameless postmortem |

**Authoring notes for each mission:**

- Starter files: at most 3 small files, under 80 lines total, using no framework (plain TS plus a tiny fake `api` module the sandbox provides).
- Tests: 3–6 Vitest-style tests, including at least one detector test per flaw used.
- Patch variants: at least 1 per tier (low, mid, high) for Assisted and Hunt missions.
- Ownership questions: 2–4, at least one "predict the output order" for missions 1, 2 and 8. Use a `write` question where the mission's life-cycle stage calls for an artifact (missions 4, 6, 7, 9, 10, 11 have one).
- Problem statement: a declarative `spec` (context, stages, Given / When / Then requirements, constraints, non-goals). Say what must be true, not how to code it.
- Delayed consequence demo: mission 2's flaw should be set to fire after mission 4, so every playtester sees one incident.

## Build plan

Build in 7 milestones. Each ends with something playable or testable, and the next one doesn't start until its acceptance criteria pass.

1. **M0 — Foundations.** Monorepo (pnpm + Turborepo): `apps/web` (Next.js on Cloudflare Workers via OpenNext; the API lives here as route handlers), `packages/db`, `packages/content`, `packages/ui`, `packages/sim`, `packages/sandbox`. Design tokens as CSS variables + Tailwind theme. D1 + Drizzle schema and migrations. wrangler config with D1, Workers AI and static-asset bindings. Content compiled from `content/` into `packages/content`. CI with typecheck, lint and tests; deploys send `main` to production and each PR to a preview URL.
   - Done when: `pnpm dev` runs the app locally against a local D1, the schema migrates, a sample mission compiles from YAML, wrangler deploy --dry-run fits the Free plan's size limit, and the app is live on a workers.dev URL.
2. **M1 — Sandbox and tests.** The Web Worker sandbox (packages/sandbox) boots in the Mission screen, load starter files, run mission tests, and stream results to the bottom drawer.
   - Done when: mission 2's tests pass for the correct solution and fail for each flawed variant, in under 2 s, with the sandbox's own test suite green in headless Chromium.
3. **M2 — Mission screen and phases.** HUD, three-tab work panel, Monaco with diff view, the 5-phase flow, brief scoring, patch-tier selection, review gate, ownership check and results screen. 3D viewport can be a placeholder.
   - Done when: missions 0–2 are playable end to end with correct scoring, using placeholder visuals.
4. **M3 — The 3D factory.** React Three Fiber scene of The Loop factory, driven by an event stream from the sandbox (see Technical architecture). Camera, art direction, performance budget, 2D fallback.
   - Done when: mission 1's simulation shows the real execution order of the player's code, and the scene holds 60 fps on an M1 MacBook Air.
5. **M4 — Progression.** Accounts per the Sign-up and onboarding flow section (Better Auth: email magic link + GitHub OAuth, guest progress merge), XP, ranks, licenses, Echo energy, city hub and district view, public profile.
   - Done when: a new user can sign up after mission 0 without losing progress, and earning a license shows on their public profile.
6. **M5 — Consequences and incidents.** Scheduling, firing, incident trace screen, license loss.
   - Done when: approving the flawed patch in mission 2 fires an incident after mission 4, and tracing it works.
7. **M6 — Content and launch.** All 9 missions authored and tested, landing page per the Landing page section, analytics events, playtest with 10 developers.
   - Done when: 7 of 10 playtesters finish mission 0 and at least 5 reach mission 4.

### Global acceptance criteria

- Every flaw has a detector test, and every patch variant's flaws are caught by its tests (CI check).
- No mission requires a backend call to run code; code only runs in the browser sandbox.
- Keyboard accessible: every action in the Mission screen is reachable without a mouse; 3D view has a text description of what's happening.
- Analytics events: `mission_started`, `phase_completed`, `patch_verdict`, `incident_fired`, `incident_traced`, `license_earned`, `signup_completed`, plus the funnel and mode events listed in `docs/ANALYTICS.md` (`phase_timed`, `mission_abandoned`, `energy_spent`, `hint_used`, `review_correct`, Daily, Gauntlet, drills, exam, badges, consent).

### Non-goals for the MVP

- Live LLM code generation by Echo.
- Districts other than The Loop (show them locked in fog).
- Multiplayer, Red Team mode, raids, leagues, the team dashboard (gated on Teams waitlist demand).
- Payments, teams/B2B accounts, admin or content-authoring UI.
- Mobile mission gameplay (the Daily Diff is the exception), languages other than JS/TS, sound design beyond a few UI sounds.
