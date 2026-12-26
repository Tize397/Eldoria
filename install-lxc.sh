#!/usr/bin/env bash
# Eldoria in einem Debian-12-LXC auf Proxmox installieren (ohne Docker).
# Aufruf im Container als root:  bash scripts/install-lxc.sh
set -euo pipefail
APP_DIR=/opt/eldoria
WEB_DIR=/var/www/eldoria

apt-get update
apt-get install -y nginx git rsync curl ca-certificates
# Node.js 22 (Debian 12 liefert nur Node 18 – der Build benötigt mindestens 20.19)
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

cd "$(dirname "$0")/.."
SRC=$(pwd)
if [ "$SRC" != "$APP_DIR" ]; then
  mkdir -p "$APP_DIR"
  rsync -a --delete --exclude node_modules --exclude dist "$SRC"/ "$APP_DIR"/
fi
cd "$APP_DIR"
npm ci
npm run build
mkdir -p "$WEB_DIR"
rsync -a --delete dist/ "$WEB_DIR"/

sed "s#/usr/share/nginx/html#$WEB_DIR#" deploy/nginx.conf > /etc/nginx/sites-available/eldoria
ln -sf /etc/nginx/sites-available/eldoria /etc/nginx/sites-enabled/eldoria
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
echo "Fertig. Eldoria läuft unter http://$(hostname -I | awk '{print $1}')/"
