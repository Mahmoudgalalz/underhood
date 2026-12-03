#!/usr/bin/env bash
# One-time Cloudflare setup for Underhood. Safe to re-run.
#   - logs wrangler in (browser) if needed
#   - creates the staging + production D1 databases and writes their ids into apps/web/wrangler.jsonc
#   - prints the dashboard steps that have no CLI (AI Gateway, Turnstile)
set -euo pipefail
cd "$(dirname "$0")/.."
WEB=apps/web
W="pnpm --filter @underhood/web exec wrangler"

echo "› Checking Cloudflare login"
if ! $W whoami 2>/dev/null | grep -q "associated with the email\|Account ID"; then
  $W login
fi
$W whoami | grep -E "email|Account" || true

ensure_db() {
  local env="$1" name id current
  name=$(node scripts/lib/wrangler-config.cjs "$env" d1-name)
  current=$(node scripts/lib/wrangler-config.cjs "$env" d1-id)
  id=$($W d1 list --json 2>/dev/null | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s.slice(s.indexOf('[')));const d=j.find(x=>x.name==='$name');process.stdout.write(d?d.uuid:'')})")
  if [ -z "$id" ]; then
    echo "› Creating D1 database $name"
    $W d1 create "$name" >/dev/null
    id=$($W d1 list --json | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s.slice(s.indexOf('[')));process.stdout.write(j.find(x=>x.name==='$name').uuid)})")
  else
    echo "› D1 database $name exists ($id)"
  fi
  if [ "$current" != "$id" ]; then
    # replace the placeholder (or a stale id) for this env only
    node -e "
      const fs=require('fs');const p='$WEB/wrangler.jsonc';let s=fs.readFileSync(p,'utf8');
      const re=new RegExp('(\"database_name\": \"$name\", \"database_id\": \")[^\"]*(\")');
      if(!re.test(s)){console.error('could not find $name in wrangler.jsonc');process.exit(1)}
      fs.writeFileSync(p,s.replace(re,'\$1$id\$2'));"
    echo "  wrote id into $WEB/wrangler.jsonc (commit this change)"
  fi
}

ensure_db staging
ensure_db production

cat <<'MSG'

✓ D1 ready.

Dashboard steps (no CLI for these, ~2 minutes, all free):
  1. Claude: put an Anthropic API key in ANTHROPIC_API_KEY in each .dev.vars.<env> (pnpm secrets:<env> uploads it).
     Optional: dash.cloudflare.com → AI → AI Gateway → Create gateway "underhood", then set CF_ACCOUNT_ID in
     wrangler.jsonc vars so Claude calls get logs and caching. Without a key, grading falls back to keywords.
  2. Turnstile: dash.cloudflare.com → Turnstile → Add widget "underhood",
     hostnames: underhood.kroking.dev, underhood-dev.kroking.dev, localhost. Mode: Invisible.
     Put the site key in apps/web/wrangler.jsonc (env.production.vars.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
     and staging too if you don't want the always-pass test key there), and the secret in .dev.vars.<env>.
  3. kroking.dev must be a zone in this Cloudflare account. The deploy attaches the
     custom domains underhood.kroking.dev and underhood-dev.kroking.dev automatically (DNS + TLS).

Next:
  cp apps/web/.dev.vars.example apps/web/.dev.vars.staging     # fill in
  cp apps/web/.dev.vars.example apps/web/.dev.vars.production  # fill in
  pnpm deploy:staging        # first deploy creates the Worker
  pnpm secrets:staging       # then upload its secrets
MSG
