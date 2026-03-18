#!/bin/sh
set -eu

mkdir -p /app/data /app/public/uploads/audio /app/public/uploads/questions

if [ -z "${AUTH_SECRET:-}" ]; then
  echo "AUTH_SECRET is required in container deployments." >&2
  exit 1
fi

npx prisma db push --skip-generate

exec npx next start -H 0.0.0.0 -p "${PORT:-3000}"
