# Underhood

A browser game where developers restore a 3D city that an AI built and nobody reviewed.
Spec: [`docs/BUILD_SPEC.md`](docs/BUILD_SPEC.md) · Agent briefs: [`agents/`](agents/) · Original package notes: [`docs/HANDOFF_PACKAGE.md`](docs/HANDOFF_PACKAGE.md)

| Environment | URL | Worker | D1 |
|---|---|---|---|
| Production | https://underhood.kroking.dev | `underhood` | `underhood-production` |
| Staging | https://underhood-dev.kroking.dev | `underhood-staging` | `underhood-staging` |
| Local | http://localhost:3000 | — | local SQLite in `apps/web/.wrangler` |

Everything runs on Cloudflare's **free** plans:

| Cloudflare product | Used for |
|---|---|
| Workers (Free) + Static Assets | The Next.js app (via OpenNext) and its API. Static files are free and don't count toward requests. |
| Workers Custom Domains | `underhood.kroking.dev` / `underhood-dev.kroking.dev`, DNS + TLS created on deploy |
| D1 | Per-user data (one database per environment), Time Travel backups |
| AI Gateway (optional) | Logs and caching for Claude calls (set `CF_ACCOUNT_ID`) |
| Workers Rate Limiting binding | Per-user/IP API limits without D1 or KV writes |
| Turnstile | Bot check on email sign-in and the waitlist |
| Workers Logs (observability) | Request logs and CPU time per route |
| Cache API | Public profile pages cached at the edge for 5 minutes |

Outside Cloudflare: Claude Haiku 5.5 through the Anthropic API for grading and Echo's replies (paid per token: about $0.0003 per grading call, capped at 80 calls per player per day), Resend for magic-link email and PostHog for analytics (both free tiers). Without `ANTHROPIC_API_KEY`, grading falls back to keyword matching and Echo to canned lines, so local dev needs no key.

## Local development

```bash
pnpm install
```

```bash
pnpm db:migrate:local
```

```bash
pnpm dev
```

`pnpm preview` builds the real Worker and runs it in `workerd` at http://localhost:8787, which catches runtime differences before you deploy.

## Deploying from your machine

### One-time setup

1. `kroking.dev` must be a zone in your Cloudflare account.
2. Log in and create the D1 databases (writes their ids into `apps/web/wrangler.jsonc`; commit that change):

```bash
pnpm cf:setup
```

3. In the dashboard: create an AI Gateway named `underhood`, and a Turnstile widget for both hostnames (the setup script prints exact steps).
4. Create the secret files (gitignored) and fill them in:

```bash
cp apps/web/.dev.vars.example apps/web/.dev.vars.staging
```

```bash
cp apps/web/.dev.vars.example apps/web/.dev.vars.production
```

### Every deploy

```bash
pnpm deploy:staging
```

```bash
pnpm deploy:production
```

Each deploy runs the checks (typecheck, tests, content check, hex check), builds with the environment's public vars baked in, checks the Worker size against the Free plan, applies D1 migrations, deploys, and hits `/api/health`. Production refuses a dirty working tree and asks for confirmation. Flags: `--yes`, `--skip-checks`, `--skip-migrations`.

After the first deploy of an environment, upload its secrets (again whenever they change):

```bash
pnpm secrets:staging
```

```bash
pnpm secrets:production
```

Staging is never indexed (`robots.txt` disallows everything and pages send `noindex`), and it shows a small "staging" tag. To keep it private, put Cloudflare Access (Zero Trust, free up to 50 users) in front of `underhood-dev.kroking.dev`.

Optional: `.github/workflows/deploy.yml` can deploy from GitHub instead (set `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and the repo variable `CF_DEPLOY_ENABLED=true`).

## Repo layout

```
apps/web/            Next.js app + Route Handlers + wrangler.jsonc
packages/db/         Drizzle schema + migrations (applied by wrangler)
packages/content/    content/*.yaml -> validated, compiled typed modules (public + server-only)
packages/sandbox/    browser Web Worker runner, test runner, trace shim
packages/sim/        trace events -> timeline for the scene
packages/ui/         tokens build (design/tokens/tokens.json -> CSS vars, Tailwind theme, TS)
content/             missions, flaws, patch variants, questions
design/              design agent's deliverables (read-only for code)
scripts/             cf-setup, cf-secrets, deploy, size and hex checks
```
