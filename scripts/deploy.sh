#!/usr/bin/env bash
# Build and deploy Underhood from your machine.
#   pnpm deploy:staging                 -> https://underhood-dev.kroking.dev
#   pnpm deploy:production              -> https://underhood.kroking.dev (asks to confirm)
# Flags: --yes (skip prompt)  --skip-checks (skip typecheck/tests)  --skip-migrations
set -euo pipefail
cd "$(dirname "$0")/.."
ENV="${1:?usage: deploy.sh staging|production [--yes] [--skip-checks] [--skip-migrations]}"; shift || true
YES=0; CHECKS=1; MIGRATE=1
for a in "$@"; do case "$a" in --yes) YES=1;; --skip-checks) CHECKS=0;; --skip-migrations) MIGRATE=0;; esac; done
[[ "$ENV" == staging || "$ENV" == production ]] || { echo "env must be staging or production"; exit 1; }

W="pnpm --filter @underhood/web exec wrangler"
URL=$(node scripts/lib/wrangler-config.cjs "$ENV" app-url)
if node scripts/lib/wrangler-config.cjs "$ENV" d1-id | grep -q REPLACE; then
  echo "D1 id for $ENV isn't set. Run: pnpm cf:setup"; exit 1
fi

if [[ "$ENV" == production ]]; then
  if [[ -n "$(git status --porcelain)" ]]; then echo "✗ Working tree is dirty. Commit first so production matches a commit."; exit 1; fi
  if [[ $YES -eq 0 ]]; then
    read -r -p "Deploy $(git rev-parse --short HEAD) to PRODUCTION ($URL)? [y/N] " ok
    [[ "$ok" == y || "$ok" == Y ]] || exit 1
  fi
fi

if [[ $CHECKS -eq 1 ]]; then
  echo "› Checks"
  pnpm -s turbo run typecheck test --output-logs=errors-only
  pnpm -s --filter @underhood/content check
  node scripts/check-hex.mjs
fi

echo "› Build ($ENV)"
eval "$(node scripts/lib/wrangler-config.cjs "$ENV" vars-export)"
pnpm -s turbo run build --filter=@underhood/web^... --output-logs=errors-only
(cd apps/web && NEXT_TELEMETRY_DISABLED=1 pnpm -s build:worker)
node scripts/check-size.mjs

if [[ $MIGRATE -eq 1 ]]; then
  echo "› D1 migrations ($ENV)"
  $W d1 migrations apply DB --remote --env "$ENV"
fi

echo "› Deploy ($ENV)"
(cd apps/web && pnpm exec opennextjs-cloudflare deploy --env "$ENV")

echo "› Smoke test $URL/api/health"
for i in 1 2 3 4 5 6; do
  if body=$(curl -fsS "$URL/api/health" 2>/dev/null) && echo "$body" | grep -q '"ok":true'; then
    echo "✓ $body"; echo "✓ Live: $URL"; exit 0
  fi
  sleep 5
done
echo "! Health check didn't pass yet (first custom-domain deploys can take a minute for TLS). Check $URL/api/health"
