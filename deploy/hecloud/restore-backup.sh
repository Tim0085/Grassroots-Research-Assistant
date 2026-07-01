#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/grassroots-research-assistant}"
BACKUP_PATH="${1:-}"

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run this script as root." >&2
  exit 1
fi

if [ -z "${BACKUP_PATH}" ]; then
  echo "Usage: bash restore-backup.sh /path/to/gra-backup.tgz" >&2
  exit 1
fi

if [ ! -f "${BACKUP_PATH}" ]; then
  echo "Backup file not found: ${BACKUP_PATH}" >&2
  exit 1
fi

if [ ! -f "${APP_DIR}/compose.yml" ]; then
  echo "compose.yml was not found in ${APP_DIR}" >&2
  exit 1
fi

cd "${APP_DIR}"

if docker compose ps --status running --quiet app | grep -q .; then
  docker compose stop app
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
PRE_RESTORE_DIR="${APP_DIR}/_pre_restore_${STAMP}"
mkdir -p "${PRE_RESTORE_DIR}"

if [ -d "${APP_DIR}/data" ]; then
  tar -czf "${PRE_RESTORE_DIR}/data-before-restore.tgz" -C "${APP_DIR}" data
fi

if [ -d "${APP_DIR}/uploads" ]; then
  tar -czf "${PRE_RESTORE_DIR}/uploads-before-restore.tgz" -C "${APP_DIR}" uploads
fi

TMP_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "${TMP_DIR}"
}
trap cleanup EXIT

tar -xzf "${BACKUP_PATH}" -C "${TMP_DIR}"

DB_PATH="$(find "${TMP_DIR}" -type f -name dev.db -print -quit)"
if [ -z "${DB_PATH}" ]; then
  echo "dev.db was not found in backup." >&2
  exit 1
fi

DATA_SRC="$(dirname "${DB_PATH}")"
UPLOADS_SRC="$(find "${TMP_DIR}" -type d -path "*/public/uploads" -print -quit)"
if [ -z "${UPLOADS_SRC}" ]; then
  UPLOADS_SRC="$(find "${TMP_DIR}" -type d -name uploads -print -quit)"
fi

mkdir -p "${APP_DIR}/data" "${APP_DIR}/uploads"
cp -a "${DATA_SRC}/." "${APP_DIR}/data/"

if [ -n "${UPLOADS_SRC}" ]; then
  cp -a "${UPLOADS_SRC}/." "${APP_DIR}/uploads/"
else
  echo "Uploads directory was not found in backup. Continuing with database only." >&2
fi

INTEGRITY_RESULT="$(sqlite3 "${APP_DIR}/data/dev.db" 'PRAGMA integrity_check;')"
if [ "${INTEGRITY_RESULT}" != "ok" ]; then
  echo "SQLite integrity check failed: ${INTEGRITY_RESULT}" >&2
  exit 1
fi

docker compose up -d

echo "Restore complete. Previous data backups are in ${PRE_RESTORE_DIR}"
