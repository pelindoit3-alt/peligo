#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

echo "=== [1/5] Pull update terbaru dari GitHub ==="
OLD_LOCK_HASH="$(sha256sum package-lock.json 2>/dev/null | awk '{print $1}' || true)"
git pull origin main
NEW_LOCK_HASH="$(sha256sum package-lock.json 2>/dev/null | awk '{print $1}' || true)"

if [ ! -d node_modules ] || [ "$OLD_LOCK_HASH" != "$NEW_LOCK_HASH" ]; then
  echo "=== [2/5] Dependency berubah, menjalankan npm install ==="
  npm install --no-audit --no-fund
else
  echo "=== [2/5] Dependency tidak berubah, lewati npm install ==="
fi

echo "=== [3/5] Build aplikasi Next.js ==="
npm run build

echo "=== [4/5] Perbaiki hak akses static (.next & public) ==="
chmod -R a+rX "$APP_DIR/.next" "$APP_DIR/public"

echo "=== [5/5] Restart PM2 ==="
pm2 restart all --update-env
pm2 list

echo "=== Deploy PLORA selesai! ==="
