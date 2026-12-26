#!/usr/bin/env bash
# Neue Version einspielen (Spielstände liegen im Browser und bleiben erhalten).
set -euo pipefail
cd /opt/eldoria
[ -d .git ] && git pull --ff-only || echo "Kein Git-Repository – neue Dateien bitte vorher nach /opt/eldoria kopieren."
npm ci
npm run build
rsync -a --delete dist/ /var/www/eldoria/
echo "Update fertig. Die App lädt die neue Version beim nächsten Öffnen automatisch."
