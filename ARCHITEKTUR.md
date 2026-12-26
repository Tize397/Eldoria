# Architekturentscheidung

## Ziele
1. Die Spielmechanik funktioniert vollständig ohne KI und ohne Internet.
2. Es gibt **eine** verbindliche Datenquelle für alle Spielwerte.
3. Spätere Erweiterungen sollen ohne Umbau möglich sein: zentrale Datenbank, Mehrgeräte-Sync, KI-API.

## Entscheidungen

| Thema | Entscheidung | Begründung |
|---|---|---|
| Oberfläche | React 18 + TypeScript + Vite | Wie gewünscht. Ausgereift, schneller Build, starke Typprüfung für das umfangreiche Datenmodell |
| Gestaltung | Tailwind CSS + eigenes Designsystem (`src/index.css`) | Einheitliche Komponenten (Karten, Pergament, Knöpfe ≥ 44 px Touch-Fläche) |
| Zustand | Zustand + Immer | Kleiner, schneller Speicher. Immer erlaubt gut lesbare Änderungen bei unveränderlichen Daten |
| Speicherung | IndexedDB über Dexie, hinter dem Interface `StorageAdapter` | Offline-fähig, große Datenmengen (Bilder), robust. Das Interface kapselt den Speicherort |
| Validierung | Zod | Prüfung von Importdateien und Claude-Änderungen mit verständlichen Fehlermeldungen |
| Karten | Eigenes SVG mit Zoom/Verschieben (`PanZoom`) | Keine Kartenbibliothek nötig. Schaltflächen und Markierungen bleiben normale React-Elemente. Statische Hintergründe werden einmalig gerastert, damit Zoomen auch auf Smartphones flüssig läuft |
| Navigation | Hash-Router | Funktioniert auf jedem statischen Webserver ohne Zusatzkonfiguration |
| PWA | vite-plugin-pwa (Workbox) | Installierbar, offline nutzbar, automatische Updates |
| Hosting | Statische Dateien hinter nginx (LXC oder Docker) | Kein Server-Code nötig, minimaler Wartungsaufwand auf Proxmox |
| Regelwerk | Vereinfachtes D&D 5e (SRD 5.1, frei nutzbar) | Einsteigerfreundlich, und Claude kennt die Regeln gut |

**Abweichung von der Vorgabe:** keine. Eine „geeignete Datenbank“ ist im ersten Stand IndexedDB im Browser. Weil ihr an einem Gerät spielt, braucht es keinen Server mit Datenbank.

## Schichten

```
src/core/        Spielzustand & Regeln – reines TypeScript, keine UI
  types.ts         Datenmodell (Campaign, Character, GameMap, Quest, Npc, Combat, DiceRoll …)
  rules.ts         Modifikatoren, Übungsbonus, Fertigkeiten, TP-Logik, Raster-Distanzen
  dice.ts          Würfel-Parser, Zufall (crypto), Vorteil/Nachteil, unveränderliche Ergebnisse
  srd.ts           Völker- und Klassenvorlagen für die Charaktererstellung
  seed.ts          Startwelt Eldoria
  changes.ts       Änderungsprotokoll: Schema, Plausibilitätsprüfung, Vorschau, Anwendung
  summary.ts       Textzusammenfassung für den Dungeon Master
  saveFile.ts      Export-/Importformat, Schemaprüfung, Migrationen
src/data/        Speicherschicht (StorageAdapter → IndexedDbStorage)
src/state/       Store (automatisches Speichern, Speicherpunkte) und Spielaktionen
src/ai/          Vorbereitete KI-Schnittstelle (AiAdapter) – noch nicht implementiert
src/ui/          Oberfläche (Layout, Komponenten, Seiten, Karten)
```

## Erweiterungspunkte

**Zentrale Datenbank / Mehrgeräte-Sync:** Eine Klasse `ServerStorageAdapter implements StorageAdapter` in `src/data/` ergänzen, z. B. als REST-API mit SQLite auf dem Proxmox-Server, und in `src/state/store.ts` austauschen. Die Revisionsnummer jedes Spielstands lässt sich dann für die Konflikterkennung nutzen.

**KI-API:** `src/ai/aiAdapter.ts` definiert `AiAdapter.narrate()`. Eine KI erhält den Spielstand ausschließlich über `buildDmSummary()`. Sie kann Werte ausschließlich über das Änderungsprotokoll ändern und durchläuft damit dieselbe Prüfung und Vorschau wie ein manueller Import. Der API-Schlüssel gehört auf einen eigenen Server, nicht in den Browser.

**Neue Felder im Spielstand:** `SCHEMA_VERSION` in `types.ts` erhöhen und in `saveFile.ts` eine Migration eintragen. Ältere Exporte bleiben so importierbar.

## Bekannte Grenzen
- Die Spieler-/Spielleiteransicht ist ein Umschalter und kein Zugriffsschutz. Wer das Gerät bedient, kann umschalten.
- Charakterbögen bilden die Regeln der Stufe 1 automatisch ab. Beim Stufenaufstieg werden neue Klassenfähigkeiten und TP-Erhöhungen von Hand eingetragen; die App erinnert an den Aufstieg.
- Mehrere Kampagnen gleichzeitig werden noch nicht unterstützt. Ihr könnt aber jederzeit exportieren, eine neue Kampagne beginnen und später wieder importieren.
