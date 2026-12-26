# ELDORIA – die digitale Pen-&-Paper-Plattform

Eldoria ist das digitale Spielbrett für eure Fantasy-Kampagne. Die App übernimmt die komplette Spielmechanik: Charakterbögen, Inventar, Würfel, Karten, Kämpfe, Quests, Tagebuch und NPCs. Claude leitet die Geschichte als Dungeon Master in der Claude-App. Eldoria ist dabei die verbindliche Quelle für alle Spielwerte.

- Funktioniert vollständig **ohne KI-Dienst** und ohne Internet, sobald die App einmal geladen ist.
- Alle Daten liegen **lokal im Browser** (IndexedDB) und werden bei jeder Änderung sofort gespeichert.
- Die App ist auf **Deutsch** und läuft auf Smartphones, Tablets und PCs. Sie lässt sich als App installieren (PWA).

---

## Schnellstart (lokal auf dem Laptop/PC)

Voraussetzung: [Node.js](https://nodejs.org) ab Version 20.19 (empfohlen: 22 LTS).

```bash
npm install
npm run build
npm run preview        # → http://localhost:4173
```

Für die Entwicklung mit automatischem Neuladen: `npm run dev`.

`localhost` gilt als sichere Adresse. Deshalb funktionieren dort auch App-Installation, Offline-Modus und Zwischenablage ohne HTTPS.

---

## Erste Sitzung – so geht's

1. **Helden erstellen** (Helden → „Neuer Held“). Der Assistent schlägt passende Werte für die gewählte Klasse vor.
2. Oben auf **Spielleiteransicht** schalten → **Spielstand & Claude** → „Spielleiter-Briefing einschließen“ anhaken → **Kopieren**.
3. In der Claude-App eine neue Unterhaltung starten und den **Start-Prompt** (siehe unten) plus den kopierten Text einfügen. Danach auf Voice-Modus wechseln und spielen.
4. Während des Spiels tragt ihr Würfe, Schaden, Gold usw. direkt in Eldoria ein.
5. Am Ende einer Szene sagt ihr Claude: *„Bitte die Änderungen im Eldoria-Format.“* Den JSON-Block fügt ihr unter **Spielstand & Claude → Änderungen vom Dungeon Master übernehmen** ein. Eldoria zeigt jede Änderung vorher an und lehnt unplausible ab.
6. Zu Beginn jeder weiteren Sitzung: „Spielstand für Dungeon Master kopieren“ (ohne Briefing) und in Claude einfügen.

### Start-Prompt für Claude

```
Du bist der Dungeon Master unserer Fantasy-Kampagne „Eldoria“. Wir sind zwei Spieler ohne D&D-Erfahrung,
erkläre Regeln kurz, wenn sie zum ersten Mal vorkommen. Wir spielen vereinfachtes D&D 5e über Sprache:
Erzähle in kurzen, bildhaften Abschnitten, sprich Personen mit eigener Stimme und frag am Ende, was wir tun.

Die Eldoria-App ist die verbindliche Quelle für alle Werte, Orte, Personen, Uhrzeit und Wetter.
Erfinde keine Werte, frag im Zweifel nach. Wir würfeln selbst in der App. Nenne bei Proben den SG.
Im Kampf nenne immer genaue Felder (z. B. „Goblin 1 auf F5“). Pro Zug gilt eine Aktion.

Halte die Welt lebendig: Nutze Tageszeit, Wetter und Mond, lass die Uhren weiterlaufen, spiele
Ziel, Schwäche und Bindung unserer Helden an und lass Personen sich erinnern, wie wir sie behandelt haben.
Gib uns Fundstücke über die App, statt sie vorzulesen. Wer seine Schwäche ausspielt, bekommt Heldenmut.
Verrate nie etwas aus dem Spielleiter-Briefing, bevor wir es selbst herausfinden.

Wenn wir „Änderungen bitte“ sagen, fasse alle Änderungen seit dem letzten Mal als JSON im
Eldoria-Format zusammen (steht am Ende des Spielstands). Hier ist der aktuelle Spielstand:
[hier den kopierten Text einfügen]
```

---

## Funktionen im Überblick

| Bereich | Was ihr damit macht |
|---|---|
| **Spieltisch (Übersicht)** | Alles auf einen Blick, zuerst schlank: Helden (TP, RK, Zustände, Zauberplätze, Todesrettungswürfe), Mini-Weltkarte mit Gruppe, aktive Quests mit nächstem Hinweis, offener Kampf als Mini-Raster, Würfel, Gold/Vorräte, Tagebuch, Aufgaben. Antippen klappt Details auf (Attribute, Angriffe, Ausrüstung, Questdetails, Ortsinfos …); die App merkt sich das, „Alles zuklappen“ macht es wieder schlank |
| **Helden** | Erstellung mit Grundwerten je Volk + Klasse und 8 frei verteilbaren Bonuspunkten (max. +2 je Attribut, max. 18). Danach sind die Attribute nur in der Spielleiteransicht änderbar. Helden lassen sich in der Übersicht nach Bestätigung löschen. Vollständiger Charakterbogen mit automatisch berechneten Modifikatoren, Übungsbonus, Fertigkeiten, Rettungswürfen, Angriffsboni, Zaubern, Zauberplätzen und Zuständen. Antippen eines Wertes = Würfeln mit Bonus. Zauber zeigen Art, Würfel und Rettungswurf und haben eigene Würfelknöpfe |
| **Aussehen & Ausrüstung** | Ganzkörperfigur aus SVG-Ebenen (Basisfigur, Rüstung, Kopf, Waffen/Schilde, Umhänge/Taschen/Accessoires, magische Effekte). Die Figur zeigt genau das, was im Inventar angelegt ist. Abgelegte, übergebene, verkaufte oder zerstörte Gegenstände verschwinden. Beschädigte Teile zeigen Risse und Rost |
| **Inventar** | Eigenes Inventar je Held plus Gruppeninventar mit Kategorien, Seltenheit, Wert und Gewicht. Gegenstände übergebt ihr per „Übergeben“-Knopf oder (am Desktop) per Drag & Drop. Gold lässt sich verwalten und übertragen. **„Aus Katalog“** bietet über 70 Gegenstände mit Spielwerten (Waffen, Rüstungen, Foki, Tränke, Abenteuerbedarf) inklusive Suche, magischem Bonus und „direkt anlegen“ |
| **Würfel** | W4 bis W100, mehrere Würfel, Modifikator, Vorteil/Nachteil, optionaler SG. Kryptografisch sicherer Zufall. Die Historie lässt sich nicht verändern. **„Was willst du tun?“** wählt anhand der Absicht (klettern, schleichen, lügen …) die passende Probe samt Bonus |
| **Karten** | Gezeichnete Weltkarte mit 28 Orten, Entdeckungssystem und Gruppenposition. Eigene Orts- und Dungeonkarten mit Räumen, Türen, Fallen, Geheimgängen und Nebel des Krieges |
| **Kampf** | 42 Arenen in 14 Schauplätzen mit Gelände (Bäume, Felsen, Wasser, Tische …), 12 fertige Begegnungen, Schnellstart (aufstellen + Initiative + los). Felder heißen wie beim Schach (Spalten A, B, C …, Zeilen 1, 2, 3 …), jede Bewegung und jeder Angriff steht mit Feldern im Kampfprotokoll. Figuren ziehen per Maus/Finger, Wege um Hindernisse herum, nicht durch Feinde. Aktionsleiste: erst „Angriff würfeln“, bei Treffer „Schaden würfeln“ (kritisch = doppelte Würfel); Reichweite wird geprüft (Nahkampf nur daneben, Fernkampf mit Nachteil über Normalreichweite oder mit Feind daneben). Zauber verbrauchen Zauberplätze. Helden bei 0 TP würfeln Rettungswürfe gegen den Tod. Gegner können automatisch ziehen und angreifen. Claude kann Kämpfe per Änderungsprotokoll starten – mit festen Startfeldern (`startCombat` + `positions`) –, Figuren versetzen (`moveUnit`) und Gegnern Schaden geben (`unitHp`). Ein offener Kampf erscheint in der Zusammenfassung mit allen Feldern und einer Textkarte |
| **Kampfregeln** | Pro Zug eine Aktion, eine Bonusaktion, pro Runde eine Reaktion. Sichtlinie, Deckung, Licht, Zustände, Gelegenheitsangriffe, Konzentration, Flächenzauber und Sonderfähigkeiten der Gegner rechnet die App. Begegnungen passen sich an Gruppengröße, Stufe und Verletzungen an. Danach verteilt die App EP und Beute. „Regeln lockern“ erlaubt Korrekturen |
| **Zeit & Lager** | Kalender, Tageszeit, Wetter und Mondphasen. Reisen kosten Zeit und Rationen und bringen Ereignisse. Kurze und lange Rasten, Fackeln und Laternen. Uhren zeigen Bedrohungen, geheime Uhren sieht nur der Spielleiter |
| **Fundstücke** | Briefe, Aushänge und Inschriften zum Ansehen, teils versiegelt |
| **Klang** | Geräuschkulisse passend zu Ort und Wetter sowie Effekte, direkt im Browser erzeugt. Zu Beginn aus |
| **Quests & Tagebuch** | Quests mit Status, Questgeber, Ort, Belohnung und Hinweisen. Ein chronologisches Abenteuertagebuch |
| **Personen** | NPC-Datenbank mit gezeichneten Porträts, Vertrauen (−3 bis +3) und Erinnerungen an die Gruppe. Geheimnisse und unbekannte NPCs sind nur in der Spielleiteransicht sichtbar |
| **Spielleiter** | Kampagnen-Briefing, Gegnervorlagen, Freischalten von Orten, NPCs und Quests mit einem Tipp |
| **Spielstand & Claude** | Zusammenfassung für Claude, Import von Änderungen, Speicherpunkte, JSON-Export/-Import |

**Spieler-/Spielleiteransicht:** Der Umschalter oben (Smartphone) bzw. unten links (Desktop) blendet geheime Informationen ein oder aus. Er ist bewusst kein Passwortschutz, sondern schützt nur vor versehentlichem Spoilern.

---

## Ausrüstung und Werte

Das Inventar ist die einzige Quelle für Ausrüstung. Ein Gegenstand wird über den Schild-Knopf im Inventar angelegt. Die App erkennt die Art am Namen (z. B. „Kettenpanzer“, „Langschwert +1“, „Ring des Schutzes“). Im Bearbeiten-Dialog lässt sie sich auch von Hand wählen.

- **RK** wird nach den 5e-Regeln berechnet: Rüstung + GES (bei mittelschwerer Rüstung max. 2, bei schwerer keine), dazu Schild +2, magische Boni, Ring/Umhang des Schutzes, Kampfstil Verteidigung, Ungerüstete Verteidigung (Barbar/Mönch). Die Zusammensetzung wird angezeigt. Eine manuelle RK bleibt per Umschalter möglich.
- **Angriffe** entstehen aus den angelegten Waffen: Angriffsbonus (STÄ oder GES bei Finesse/Fernkampf + Übung + Magie) und Schaden.
- **Schwere Rüstung** ohne genug Stärke: −3 m Bewegung. Nachteil auf Heimlichkeit wird angezeigt.
- **Zustand (Hausregel):** *beschädigt* = −1 auf RK bzw. Angriff/Schaden und sichtbare Schäden an der Figur. *Zerstört* = keine Wirkung, wird nicht dargestellt und kann nicht angelegt werden.
- Claude kann über das Änderungsprotokoll Gegenstände anlegen (`equip`) und beschädigen (`itemCondition`).

## Speicherung, Backup und Wiederherstellung

**Wo liegen die Daten?** Im Browser des Geräts, auf dem ihr spielt (IndexedDB). Wenn ihr die App über den Proxmox-Server aufruft, liefert der Server nur die Programmdateien aus. **Die Spielstände bleiben trotzdem im Browser eures Laptops.**

Automatisch passiert Folgendes:
- Jede Änderung wird nach ca. 0,3 s gespeichert, beim Schließen sofort.
- Zu Beginn jeder Sitzung, alle 10 Minuten bei Änderungen und vor jedem Import oder jeder Wiederherstellung wird eine Sicherung angelegt. Die letzten 20 Sicherungen werden aufbewahrt.
- Jeder Spielstand trägt eine Revisionsnummer und eine Schemaversion.

**Backup (empfohlen nach jeder Sitzung):** Spielstand & Claude → **Spielstand exportieren**. Die JSON-Datei enthält alles: Charaktere, Inventar, alle Karten mit Markierungen, Quests, NPCs, Tagebuch und Würfelhistorie. Am besten in einem Cloud-Ordner oder auf dem Proxmox-Server ablegen.

**Wiederherstellen:**
- Älteren Stand im selben Browser: Spielstand & Claude → Speicherpunkte → ↺ (bei Bedarf „Automatische Sicherungen anzeigen“).
- Aus Datei oder auf einem neuen Gerät: **Spielstand importieren**. Vorher wird automatisch gesichert.

> ⚠ Wenn ihr im Browser „Websitedaten löschen“ wählt, sind auch die Spielstände weg. Deshalb regelmäßig exportieren. Den privaten Modus/Inkognito-Fenster nicht verwenden.

---

## Kostenlos veröffentlichen (GitHub Pages)

Schritt-für-Schritt-Anleitung: [docs/GITHUB-PAGES.md](docs/GITHUB-PAGES.md). GitHub baut die App bei jedem Hochladen automatisch und liefert sie per HTTPS aus – installierbar als App auf Laptop und Handy.

## Hosting auf Proxmox (Alternative)

Ausführlich in [docs/HOSTING.md](docs/HOSTING.md). Kurzfassung:

**Variante A – LXC-Container ohne Docker (empfohlen):**
```bash
# im Debian-12-LXC als root, Projektordner z. B. nach /root/eldoria kopiert
bash scripts/install-lxc.sh
```

**Variante B – Docker:**
```bash
docker compose up -d --build      # → http://<server>:8080
```

**Aktualisieren:** `bash scripts/update.sh` (LXC) bzw. `docker compose up -d --build`. Die Spielstände bleiben erhalten, weil sie im Browser liegen.

**HTTPS:** Für App-Installation, Offline-Modus und das Kopieren per Knopf verlangen Browser HTTPS. Ausnahme ist `localhost`. Über `http://192.168.x.x` funktioniert alles andere trotzdem, und Kopieren läuft dann über einen Ersatzweg. Eine HTTPS-Einrichtung mit Caddy ist in `deploy/Caddyfile` und `docs/HOSTING.md` beschrieben.

---

## Tests

```bash
npm test               # 68 Unit-Tests: Regeln, Zeit, Reisen, Rasten, Taktik, Würfel, Kampf, Arenen, Katalog, Änderungsprotokoll, Export/Import, Zusammenfassung
npm run preview &      # Server starten, dann:
npm run test:e2e       # Browser-Test: 14 Pflichtszenarien plus Kampf, Katalog, Proben, Löschen, Reise, Fundstücke, Aufstieg (35 Prüfungen) (benötigt: pip install playwright)
```

---

## Technik

React 18 + TypeScript + Vite + Tailwind CSS, Zustand + Immer, Dexie (IndexedDB), Zod, vite-plugin-pwa. Die Architektur ist in [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md) beschrieben.
