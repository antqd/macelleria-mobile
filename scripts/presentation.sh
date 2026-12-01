#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

web_port=${PRESENTATION_WEB_PORT:-3100}
api_port=${PRESENTATION_API_PORT:-3101}
web_url="http://localhost:$web_port"
api_url="http://127.0.0.1:$api_port"
state=.presentation
umask 077
mkdir -p "$state" apps/admin/public
if [ ! -s "$state/admin.env" ]; then
  printf 'ADMIN_BOOTSTRAP_EMAIL=demo@chiappetta.test\nADMIN_BOOTSTRAP_PASSWORD=%s\n' "$(openssl rand -hex 16)" > "$state/admin.env"
fi
export ADMIN_BOOTSTRAP_EMAIL="$(sed -n 's/^ADMIN_BOOTSTRAP_EMAIL=//p' "$state/admin.env")"
export ADMIN_BOOTSTRAP_PASSWORD="$(sed -n 's/^ADMIN_BOOTSTRAP_PASSWORD=//p' "$state/admin.env")"
export DATABASE_URL='postgresql://chiappetta:chiappetta_dev@127.0.0.1:55432/chiappetta?schema=presentation'
export NODE_ENV=development HOST=127.0.0.1 PORT="$api_port" ADMIN_ORIGIN="$web_url"
export API_INTERNAL_URL="$api_url" PRESENTATION_MODE=1 STRIPE_SECRET_KEY='' STRIPE_WEBHOOK_SECRET='' EXPO_ACCESS_TOKEN=''

docker compose up -d --wait postgres
npm --prefix packages/api run db:generate
npm --prefix packages/api run db:deploy
SEED_DEMO=1 npm --prefix packages/api run db:seed
./packages/api/node_modules/.bin/tsx packages/api/prisma/presentation.ts
NODE_ENV=production EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY='' npm run build:shop
NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 npm --prefix apps/admin run build

./packages/api/node_modules/.bin/tsx packages/api/src/index.ts > "$state/api.log" 2>&1 &
api_pid=$!
trap 'kill "$api_pid" 2>/dev/null || true' EXIT
for ((attempt=0; attempt<50; attempt++)); do
  if curl -fsS "$api_url/health" >/dev/null 2>&1; then break; fi
  if ! kill -0 "$api_pid" 2>/dev/null; then cat "$state/api.log" >&2; exit 1; fi
  sleep 0.2
done
curl -fsS "$api_url/health" >/dev/null
printf '\nAdmin  %s/\nApp    %s/shop\nAccesso admin in %s/admin.env\n\n' "$web_url" "$web_url" "$state"
NODE_ENV=production npm --prefix apps/admin run start -- --hostname 127.0.0.1 --port "$web_port"
