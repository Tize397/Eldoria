// Vorbereitete Schnittstelle für eine spätere KI-Anbindung (z. B. Claude API über einen eigenen Server).
// NOCH NICHT IMPLEMENTIERT – die App funktioniert vollständig ohne KI.
//
// Schichten:
//   Spielzustand  → src/core/types.ts, src/state/store.ts
//   Regelberechnung → src/core/rules.ts, src/core/dice.ts
//   Oberfläche    → src/ui/**
//   Externe KI    → dieses Modul
//
// Eine KI liest den Spielstand ausschließlich über buildDmSummary() und schreibt ausschließlich über
// das validierte Änderungsprotokoll (src/core/changes.ts). Dadurch kann sie nie direkt Werte verändern –
// jede Änderung läuft durch dieselbe Plausibilitätsprüfung und Vorschau wie beim manuellen Import.
import type { Campaign } from '../core/types';
import type { ParsedChangeFile } from '../core/changes';

export interface AiAdapter {
  readonly name: string;
  readonly available: boolean;
  /** Schickt den aktuellen Spielstand plus Spieleraktion und erhält erzählten Text + vorgeschlagene Änderungen. */
  narrate(campaign: Campaign, playerInput: string): Promise<{ text: string; changes?: ParsedChangeFile }>;
}

export class NoAiAdapter implements AiAdapter {
  readonly name = 'Keine KI (Claude-App manuell)';
  readonly available = false;
  async narrate(): Promise<{ text: string }> {
    throw new Error('Keine KI-Schnittstelle konfiguriert. Nutzt „Spielstand für Dungeon Master kopieren“ und die Claude-App.');
  }
}

export const aiAdapter: AiAdapter = new NoAiAdapter();
