#!/usr/bin/env bash
# Backup harian PostgreSQL AutoPOS: pg_dump | gzip, retensi lokal 14 hari, tanpa S3.
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

ENV_FILE="${ENV_FILE:-$REPO_ROOT/.env}"
BACKUP_DIR="${BACKUP_DIR:-$REPO_ROOT/backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
BACKUP_PREFIX="${BACKUP_PREFIX:-autopos}"

log() {
  printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S %Z')" "$*"
}

die() {
  log "GAGAL: $*" >&2
  exit 1
}

if [[ "${BACKUP_RETENTION_DAYS}" -lt 1 ]]; then
  die "BACKUP_RETENTION_DAYS harus >= 1 (saat ini: ${BACKUP_RETENTION_DAYS})."
fi

# Muat variabel dari .env repo bila DATABASE_URL belum di-set dari environment/cron.
# BACKUP_DATABASE_URL dipakai lebih dulu agar cron host tidak tertipu hostname Docker "postgres".
if [[ -z "${DATABASE_URL:-}" && -z "${BACKUP_DOCKER_CONTAINER:-}" ]]; then
  if [[ -f "${ENV_FILE}" ]]; then
    set -a
    # shellcheck disable=SC1090
    . "${ENV_FILE}"
    set +a
    log "Variabel dimuat dari ${ENV_FILE}."
  fi
fi

if [[ -n "${BACKUP_DATABASE_URL:-}" ]]; then
  DATABASE_URL="${BACKUP_DATABASE_URL}"
fi

umask 077
mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}" 2>/dev/null || true

timestamp="$(date '+%Y%m%d-%H%M%S')"
final_file="${BACKUP_DIR}/${BACKUP_PREFIX}-${timestamp}.sql.gz"
partial_file="${BACKUP_DIR}/.${BACKUP_PREFIX}-${timestamp}.sql.gz.partial"

cleanup() {
  rm -f "${partial_file}" 2>/dev/null || true
}
trap cleanup EXIT

log "Memulai backup database ke ${final_file}"

if [[ -n "${BACKUP_DOCKER_CONTAINER:-}" ]]; then
  command -v docker >/dev/null 2>&1 || die "docker tidak ditemukan di PATH."
  log "Mode Docker: pg_dump dijalankan di container ${BACKUP_DOCKER_CONTAINER}."
  docker exec "${BACKUP_DOCKER_CONTAINER}" \
    pg_dump --no-owner --no-privileges -U "${PGUSER:-autopos}" -d "${PGDATABASE:-autopos}" \
    | gzip -9 > "${partial_file}"
else
  command -v pg_dump >/dev/null 2>&1 || die "pg_dump tidak ditemukan di PATH. Pasang postgresql-client."
  [[ -n "${DATABASE_URL:-}" ]] || die "DATABASE_URL (atau BACKUP_DATABASE_URL / BACKUP_DOCKER_CONTAINER) belum di-set."
  pg_dump --no-owner --no-privileges --dbname="${DATABASE_URL}" \
    | gzip -9 > "${partial_file}"
fi

[[ -s "${partial_file}" ]] || die "Hasil backup kosong."
gzip -t "${partial_file}" || die "Arsip gzip tidak valid."
mv "${partial_file}" "${final_file}"
trap - EXIT
chmod 600 "${final_file}"

size="$(du -h "${final_file}" | awk '{print $1}')"
log "Backup selesai: ${final_file} (${size})."

# Retensi: hapus arsip yang berumur >= BACKUP_RETENTION_DAYS hari (default 14 hari).
retention_age_days=$((BACKUP_RETENTION_DAYS - 1))
deleted_count=0
while IFS= read -r old_file; do
  [[ -n "${old_file}" ]] || continue
  rm -f "${old_file}"
  deleted_count=$((deleted_count + 1))
  log "Arsip kedaluwarsa dihapus: ${old_file}"
done < <(find "${BACKUP_DIR}" -maxdepth 1 -type f -name "${BACKUP_PREFIX}-*.sql.gz" -mtime +"${retention_age_days}" -print)
log "Retensi ${BACKUP_RETENTION_DAYS} hari: ${deleted_count} arsip lama dihapus."

# Bersihkan file sementara yang tertinggal dari proses yang gagal > 1 hari.
find "${BACKUP_DIR}" -maxdepth 1 -type f -name ".${BACKUP_PREFIX}-*.partial" -mtime +0 -delete 2>/dev/null || true

exit 0
