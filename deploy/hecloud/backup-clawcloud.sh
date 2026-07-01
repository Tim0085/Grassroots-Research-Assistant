#!/usr/bin/env sh
set -eu

BACKUP_PATH="${BACKUP_PATH:-/tmp/gra-backup.tgz}"

if [ ! -f /app/data/dev.db ]; then
  echo "SQLite database was not found at /app/data/dev.db" >&2
  exit 1
fi

mkdir -p /app/public/uploads
tar -czf "${BACKUP_PATH}" -C /app data public/uploads
ls -lh "${BACKUP_PATH}"

echo "Backup created: ${BACKUP_PATH}"
