# Eldoria auf dem Proxmox-Server betreiben

Eldoria besteht nur aus statischen Dateien (HTML, JavaScript, CSS, Bilder). Der Server liefert diese Dateien aus, mehr nicht. **Die Spielstände liegen im Browser des Geräts, auf dem ihr spielt.**

## 1. Container anlegen (Proxmox-Oberfläche)

1. *Create CT* → Template **Debian 12 Standard**
2. 1 CPU-Kern, 512 MB RAM, 4 GB Speicher reichen
3. Netzwerk: DHCP oder feste IP, z. B. `192.168.178.50`
4. Container starten → Konsole öffnen

## 2. Installation

Den Projektordner in den Container kopieren, z. B. vom PC aus:

```bash
scp -r eldoria root@192.168.178.50:/root/
```

Dann im Container:

```bash
cd /root/eldoria
bash scripts/install-lxc.sh
```

Das Skript installiert nginx und Node.js 22, baut die App nach `/var/www/eldoria` und richtet nginx ein. Danach ist Eldoria unter `http://192.168.178.50/` erreichbar.

**Alternative mit Docker** (falls im Container oder auf einer VM bereits Docker läuft):

```bash
docker compose up -d --build   # http://<server>:8080
```

## 3. Starten / Stoppen

- LXC: nginx startet automatisch mit dem Container (`systemctl status nginx`)
- Docker: `docker compose up -d` bzw. `docker compose down`

## 4. Aktualisieren

Neue Projektdateien nach `/opt/eldoria` kopieren (oder `git pull`, falls ihr ein Repository nutzt), dann:

```bash
bash /opt/eldoria/scripts/update.sh
```

Die installierte App holt sich die neue Version beim nächsten Öffnen automatisch. Die Spielstände bleiben erhalten.

## 5. HTTPS (für App-Installation, Offline-Modus und Kopieren per Knopf)

Browser erlauben PWA-Installation, Service Worker und den Zugriff auf die Zwischenablage nur über HTTPS oder `localhost`. Über `http://` funktioniert die App trotzdem vollständig. Nur die Installation als App und der Offline-Modus fehlen, und Kopieren nutzt einen Ersatzweg.

**Einfachster Weg mit Caddy im selben Container:**

```bash
apt install -y caddy
cp /opt/eldoria/deploy/Caddyfile /etc/caddy/Caddyfile   # Hostnamen darin anpassen
systemctl disable --now nginx && systemctl restart caddy
```

- Im Router oder Pi-hole einen DNS-Eintrag `eldoria.home.lan → 192.168.178.50` anlegen.
- Das Caddy-Stammzertifikat (`/var/lib/caddy/.local/share/caddy/pki/authorities/local/root.crt`) auf Laptop und Handy als vertrauenswürdig importieren.

**Alternativen:** ein vorhandener Reverse Proxy (z. B. Nginx Proxy Manager mit Let's-Encrypt-DNS-Challenge) oder `tailscale serve`, falls ihr Tailscale nutzt.

## 6. Backup

Weil die Spielstände im Browser liegen, sichert ihr sie über die App:

- **Spielstand & Claude → Spielstand exportieren** nach jeder Sitzung
- Die JSON-Datei z. B. in einem Netzwerkordner auf dem Proxmox-Server oder in der Cloud ablegen
- Den Container selbst könnt ihr mit dem normalen Proxmox-Backup (vzdump) sichern. Er enthält aber nur die App, keine Spielstände.

## 7. Wiederherstellung

- **Neues Gerät oder neuer Browser:** Eldoria öffnen → Spielstand & Claude → Spielstand importieren → JSON-Datei wählen
- **Älterer Stand im selben Browser:** Spielstand & Claude → Speicherpunkte → ↺ Wiederherstellen
- **Container defekt:** neu anlegen und Schritt 2 wiederholen. Die Spielstände sind davon nicht betroffen.

## Wichtig

Die Daten gehören immer zu einer **Adresse**. `http://192.168.178.50` und `https://eldoria.home.lan` sind für den Browser zwei verschiedene Speicherorte. Wenn ihr die Adresse wechselt, vorher exportieren und unter der neuen Adresse importieren.
