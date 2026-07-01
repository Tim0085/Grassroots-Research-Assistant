#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/grassroots-research-assistant}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run this script as root." >&2
  exit 1
fi

cd "${APP_DIR}"

if [ ! -f Caddyfile.domain ]; then
  echo "Caddyfile.domain was not found in ${APP_DIR}" >&2
  exit 1
fi

cp Caddyfile.domain Caddyfile
docker compose up -d caddy
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile

echo "Caddy is now configured for https://app.gantim.pw"
