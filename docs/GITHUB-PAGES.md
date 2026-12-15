# Eldoria über GitHub Pages veröffentlichen

## 1. Repository anlegen
1. Auf github.com oben rechts **+ → New repository**
2. Name: `eldoria`, Sichtbarkeit: **Public**, nichts weiter ankreuzen → **Create repository**

## 2. Dateien hochladen
1. ZIP `Eldoria-Quellcode.zip` entpacken
2. Im neuen Repository auf **uploading an existing file** klicken
3. Den **Inhalt** des Ordners `eldoria` (nicht den Ordner selbst) ins Browserfenster ziehen
4. Unten **Commit changes**
5. Hinweis: Den Ordner `.github` nimmt der Browser beim Ziehen oft nicht mit – deshalb Schritt 3.

## 3. Bau-Anleitung anlegen
1. Im Repository **Add file → Create new file**
2. Als Dateiname genau eingeben: `.github/workflows/deploy.yml`
3. Den Inhalt der Datei `.github/workflows/deploy.yml` aus dem ZIP hineinkopieren
4. **Commit changes**

## 4. GitHub Pages einschalten
1. Im Repository **Settings → Pages**
2. Bei **Source**: **GitHub Actions** auswählen
3. Reiter **Actions** öffnen → „Eldoria veröffentlichen“ → falls nichts läuft: **Run workflow**
4. Nach ca. 2 Minuten grüner Haken. Die Adresse steht unter Settings → Pages, z. B. `https://<benutzername>.github.io/eldoria/`

## 5. Als App installieren
- **Laptop (Chrome/Edge):** Adresse öffnen → in der Adressleiste das Symbol „App installieren“ (Bildschirm mit Pfeil) → Installieren
- **Pixel (Chrome):** Adresse öffnen → Menü ⋮ → **App installieren** bzw. **Zum Startbildschirm hinzufügen**

## Updates
Geänderte Dateien wieder über **Add file → Upload files** hochladen. GitHub baut automatisch neu, die App aktualisiert sich beim nächsten Öffnen.

## Wichtig
- Spielstände bleiben im Browser des jeweiligen Geräts – nicht bei GitHub. Laptop und Handy haben getrennte Spielstände.
- Regelmäßig unter **Spielstand & Claude → Spielstand exportieren** sichern.
