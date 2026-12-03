#!/usr/bin/env bash
set -euo pipefail

# Konfigurasi Backup PostgreSQL PLORA (peligo_db)
DB_NAME="${DB_NAME:-peligo_db}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/peligo}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y-%m-%d_%H%M)"
BACKUP_FILE="${BACKUP_DIR}/${DB_NAME}_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] Mulai backup database ${DB_NAME}..."

if command -v sudo >/dev/null 2>&1 && id postgres >/dev/null 2>&1; then
  sudo -u postgres pg_dump --no-owner --no-privileges "$DB_NAME" | gzip -9 > "$BACKUP_FILE"
else
  pg_dump --no-owner --no-privileges "$DB_NAME" | gzip -9 > "$BACKUP_FILE"
fi

# Pastikan file backup tidak kosong
if [ ! -s "$BACKUP_FILE" ]; then
  echo "[ERROR] File backup kosong: ${BACKUP_FILE}" >&2
  rm -f "$BACKUP_FILE"
  exit 1
fi

chmod 600 "$BACKUP_FILE"
SIZE="$(du -h "$BACKUP_FILE" | awk '{print $1}')"
echo "[$(date '+%Y-%m-%d %H:%M:%S')] Backup berhasil: ${BACKUP_FILE} (${SIZE})"

# Hapus backup lama melebihi RETENTION_DAYS hari
find "$BACKUP_DIR" -type f -name "${DB_NAME}_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete
echo "[$(date '+%Y-%m-%d %H:%M:%S')] Rotasi backup (> ${RETENTION_DAYS} hari) selesai."
