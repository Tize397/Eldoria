// Zentraler Spielzustand (Zustand + Immer) mit automatischer Speicherung in IndexedDB.
import { create } from 'zustand';
import { produce, setAutoFreeze } from 'immer';
import type { Campaign, Snapshot } from '../core/types';
import { APP_VERSION, SCHEMA_VERSION } from '../core/types';
import { createSeedCampaign } from '../core/seed';
import { IndexedDbStorage, type StorageAdapter, requestPersistentStorage } from '../data/storage';
import { uid } from '../core/id';
import { migrate } from '../core/migrate';

setAutoFreeze(false);

export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

interface Toast {
  id: string;
  text: string;
  kind: 'info' | 'success' | 'error' | 'warn';
}

interface AppState {
  ready: boolean;
  loadError: string | null;
  campaign: Campaign;
  dmMode: boolean;
  saveStatus: SaveStatus;
  lastSavedAt: string | null;
  persistent: boolean;
  toasts: Toast[];
  init: () => Promise<void>;
  update: (fn: (draft: Campaign) => void) => void;
  replaceCampaign: (c: Campaign, reason: string) => Promise<void>;
  setDmMode: (v: boolean) => void;
  flush: () => Promise<void>;
  createSnapshot: (name: string, auto?: boolean) => Promise<void>;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: string) => void;
}

export const storage: StorageAdapter = new IndexedDbStorage();

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let dirty = false;
let changedSinceAutoBackup = false;
const AUTO_BACKUP_MINUTES = 10;
const AUTO_BACKUP_KEEP = 20;

export const useStore = create<AppState>((set, get) => ({
  ready: false,
  loadError: null,
  campaign: createSeedCampaign(),
  dmMode: typeof localStorage !== 'undefined' && localStorage.getItem('eldoria.dmMode') === '1',
  saveStatus: 'idle',
  lastSavedAt: null,
  persistent: false,
  toasts: [],

  init: async () => {
    try {
      let c = await storage.loadCampaign();
      if (!c) {
        c = createSeedCampaign();
        await storage.saveCampaign(c);
      } else {
        c = migrate(c);
      }
      set({ campaign: c, ready: true, lastSavedAt: c.updatedAt });
      // Sicherung zu Sitzungsbeginn
      await get().createSnapshot('Sitzungsbeginn', true);
      requestPersistentStorage().then((p) => set({ persistent: p }));
      setInterval(() => {
        if (changedSinceAutoBackup) get().createSnapshot('Automatische Sicherung', true);
      }, AUTO_BACKUP_MINUTES * 60 * 1000);
    } catch (e) {
      set({ loadError: (e as Error).message, ready: true });
    }
  },

  update: (fn) => {
    const next = produce(get().campaign, fn);
    if (next === get().campaign) return;
    set({ campaign: next, saveStatus: 'pending' });
    dirty = true;
    changedSinceAutoBackup = true;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => get().flush(), 350);
  },

  replaceCampaign: async (c, reason) => {
    await get().flush();
    await get().createSnapshot(`Vor: ${reason}`, true);
    const next = { ...c, revision: Math.max(c.revision, get().campaign.revision) + 1, updatedAt: new Date().toISOString() };
    set({ campaign: next });
    dirty = true;
    await get().flush();
  },

  setDmMode: (v) => {
    localStorage.setItem('eldoria.dmMode', v ? '1' : '0');
    set({ dmMode: v });
  },

  flush: async () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (!dirty) return;
    dirty = false;
    set({ saveStatus: 'saving' });
    try {
      const c = get().campaign;
      const toSave = { ...c, revision: c.revision + 1, updatedAt: new Date().toISOString() };
      await storage.saveCampaign(toSave);
      // Revision im Zustand nachziehen, ohne erneutes Speichern auszulösen
      if (get().campaign === c) set({ campaign: toSave });
      else set({ campaign: { ...get().campaign, revision: toSave.revision } });
      set({ saveStatus: 'saved', lastSavedAt: toSave.updatedAt });
    } catch (e) {
      dirty = true;
      set({ saveStatus: 'error' });
      get().toast(`Speichern fehlgeschlagen: ${(e as Error).message}`, 'error');
    }
  },

  createSnapshot: async (name, auto = false) => {
    const c = get().campaign;
    const snap: Snapshot = { id: uid(), name, createdAt: new Date().toISOString(), auto, schemaVersion: SCHEMA_VERSION, appVersion: APP_VERSION, revision: c.revision, data: structuredClone(c) };
    await storage.saveSnapshot(snap);
    if (auto) {
      changedSinceAutoBackup = false;
      await storage.pruneAutoSnapshots(AUTO_BACKUP_KEEP);
    }
  },

  toast: (text, kind = 'info') => {
    const id = uid();
    set({ toasts: [...get().toasts, { id, text, kind }] });
    setTimeout(() => get().dismissToast(id), kind === 'error' ? 7000 : 3500);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

// Beim Schließen/Wechseln der App sofort speichern
if (typeof window !== 'undefined') {
  const flushNow = () => void useStore.getState().flush();
  window.addEventListener('pagehide', flushNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushNow();
  });
  window.addEventListener('beforeunload', (e) => {
    if (dirty) {
      flushNow();
      e.preventDefault();
    }
  });
}

export const useCampaign = () => useStore((s) => s.campaign);
export const useUpdate = () => useStore((s) => s.update);
export const useDm = () => useStore((s) => s.dmMode);
export const useToast = () => useStore((s) => s.toast);
