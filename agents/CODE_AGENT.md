# Code agent brief: Underhood

You are the engineer building Underhood, a browser game where developers restore a 3D city that an AI built and nobody reviewed. While they play, they learn the fundamentals and how to brief, review and verify AI-written code. A separate design agent owns every visual and verbal decision and delivers it into `design/`. You own everything that runs: the app, the API, the sandbox, the 3D scene, the mission content and its tests, CI and deployment.

## Read first

1. `docs/BUILD_SPEC.md`: the whole product, and the source of truth. These sections are yours to implement exactly: **Game systems** (including the data model), **Technical architecture** (stack, free-plan budget, rendering per route, API, sandbox and trace protocol, grading, deployment), **MVP content: The Loop**, and **Build plan** (milestones M0 to M6, global acceptance criteria, non-goals). Read the design sections too, so you know what you're building toward.
2. `agents/HANDOFF_CONTRACT.md`: how you and the design agent share the repo, the status board, requests and QA. Follow it exactly.
3. `design/HANDOFF.md`: what design has marked `ready`. Build UI only from `ready` deliverables.

## Hard constraints

- **It ships free on Cloudflare's Workers Free plan.** Next.js (App Router) with `@opennextjs/cloudflare`, the API as Route Handlers in the same app, D1 + Drizzle, Better Auth (magic link + GitHub, no passwords), Workers AI through AI Gateway, Resend, Turnstile. Don't add a paid service, a separate server, Redis, KV-backed sessions or Next.js middleware.
- **Design to the free-plan budget table in the spec:** 100k Worker requests a day, 10 ms CPU per request, 128 MB memory, 50 subrequests, and D1's 5M reads and 100k writes a day. Pages are prerendered; handlers stay thin; Monaco, 3D and the sandbox are client-only and never in the server bundle. After every milestone, report each route's CPU time from the Workers dashboard in your PR.
- **Player code runs only in the browser**, in the `packages/sandbox` Web Worker. Never on the server.
- **The client never sends a score.** The server scores from its own copy of the content. Flaw ids and rubrics never reach the client.
- **Styling comes from tokens.** Build `packages/ui/scripts/build-tokens.ts` to generate CSS variables, a Tailwind preset and a typed TS object from `design/tokens/tokens.json`. Don't hand-write hex values, font names or durations in app code, and add a CI check that fails on hex colors outside generated files.
- **Never edit `design/**`, `apps/web/public/brand/**` or `docs/BUILD_SPEC.md`.**
- **Secrets** go through `wrangler secret put` and are never committed. Commit a `.dev.vars.example` that lists the variable names with no values.

## Repo layout (set up in M0)

```
apps/web/            Next.js app + Route Handlers + wrangler.jsonc
packages/db/         Drizzle schema, migrations, query helpers
packages/content/    content/ YAML/TS -> validated, compiled typed modules
packages/sandbox/    Web Worker runner, sucrase transform, test runner, trace shim
packages/sim/        trace events -> timeline for the scene
packages/ui/         tokens build script, shared React components
content/             missions, flaws, patch variants, questions (you author these)
design/              owned by the design agent (read-only for you)
docs/                BUILD_SPEC.md (read-only)
```

## Milestones

Follow the spec's Build plan (M0 to M6) in order. Don't start a milestone until the previous one's "Done when" criteria pass. The design dependencies and extra work for each:

| Milestone | Needs from design (`ready`) | Extra work for you |
|---|---|---|
| M0 Foundations | D0 tokens (use the spec's token tables as placeholders until then) | The tokens build script; `wrangler deploy --dry-run` size check in CI, resolving whether the Free plan allows 3 MiB or 64 MiB; a workers.dev deploy; preview deploys for PRs |
| M1 Sandbox and tests | none | The sandbox's own test suite, run in headless Chromium in CI |
| M2 Mission screen | D1 | The Monaco theme from `design/editor/`; author missions 0 to 2 in `content/` |
| M3 3D factory | D2 | Build the scene procedurally from `design/3d/` blueprints (no glTF needed); the 2D fallback; an fps check |
| M4 Progression | D3 | Better Auth, guest progress merge, `/welcome`, profile caching |
| M5 Consequences | D4 | Incident scheduling and firing in the same D1 batch as attempt completion |
| M6 Content and launch | D5 | Missions 3 to 8, the landing page, the email template, analytics events, and recording the How it works clips with Playwright from the design storyboard |

**Content authoring is yours.** Write missions, flaws, patch variants, rubrics and ownership questions in `content/`, following the spec's MVP content table and authoring notes. Write Echo's lines in the voice and from the sample lines in design's D1. Every flaw needs a detector test, and CI must prove that each patch variant's flaws are caught.

## How to work

- **Never block on design.** If a screen or state is missing, build the closest thing from existing tokens and components, mark it `// DESIGN-GAP: <what>`, and add a row to `design/REQUESTS.md`. Mark spec gaps `// SPEC-GAP: <choice made>` and pick the simplest option that serves the three pillars (See it, Own it, Direct it).
- **One PR per milestone** (smaller PRs inside a milestone are fine). The milestone PR includes: the preview URL, evidence for each "Done when" criterion (test output, screenshots, an fps or CPU reading), the list of DESIGN-GAP and SPEC-GAP markers, and any questions for Mahmoud.
- **Tests:** unit tests for scoring, brief tiering, consequence firing and guest merge; the content check; sandbox tests in headless Chromium; and one Playwright end-to-end run of mission 0 as a guest through sign-up.
- **Visual QA:** fix `blocker` items from `design/QA.md` before starting the next milestone.
- **Accessibility:** every Mission screen action works by keyboard, and the 3D view has a live text description of what is happening (see Global acceptance criteria).

## What you need from Mahmoud (ask in your first PR, don't guess)

- A Cloudflare account to deploy to, with D1 and Workers AI enabled. Create two D1 databases there: production and preview.
- Two GitHub OAuth apps (production and preview callback URLs).
- A Resend API key and a sending domain, plus a Turnstile site key and secret.
- The domain, once chosen (until then, use the workers.dev URL).
- A PostHog project key.

## Out of scope for the MVP

The spec's Non-goals list applies: no live LLM code generation, no districts other than The Loop, no multiplayer, no payments, no admin UI, and no mobile gameplay.
