#!/usr/bin/env bash
# Upload secrets for an environment from apps/web/.dev.vars.<env> (gitignored) in one call.
# Usage: pnpm secrets:staging | pnpm secrets:production
set -euo pipefail
cd "$(dirname "$0")/.."
ENV="${1:?usage: cf-secrets.sh staging|production}"
FILE="apps/web/.dev.vars.$ENV"
[ -f "$FILE" ] || { echo "Missing $FILE. Copy apps/web/.dev.vars.example and fill it in."; exit 1; }

TMP=$(mktemp)
trap 'rm -f "$TMP"' EXIT
# .env -> JSON, skipping comments and empty values
node -e "
  const lines=require('fs').readFileSync('$FILE','utf8').split(/\r?\n/);
  const o={};for(const l of lines){const m=l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);if(m&&m[2])o[m[1]]=m[2].replace(/^[\"']|[\"']$/g,'');}
  if(!Object.keys(o).length){console.error('no values in $FILE');process.exit(1)}
  require('fs').writeFileSync('$TMP',JSON.stringify(o));
  console.error('› uploading: '+Object.keys(o).join(', '));"
pnpm --filter @underhood/web exec wrangler secret bulk "$TMP" --env "$ENV"
