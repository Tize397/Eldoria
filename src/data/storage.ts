// Speicher-Schnittstelle. Die App spricht nur mit diesem Interface – heute steckt IndexedDB dahinter,
// später kann z. B. ein ServerStorageAdapter (REST-API auf dem Proxmox-Server) ergänzt werden.
import Dexie, { type Table } from 'dexie';
import type { Campaign, Snapshot } from '../core/types';

export interface SnapshotMeta {
  id: string;
  name: string;
  createdAt: string;
  auto: boolean;
  schemaVersion: number;
  appVersion: string;
  revision: number;
}

export interface StorageAdapter {
  loadCampaign(): Promise<Campaign | null>;
  saveCampaign(c: Campaign): Promise<void>;
  listSnapshots(): Promise<SnapshotMeta[]>;
  getSnapshot(id: string): Promise<Snapshot | null>;
  saveSnapshot(s: Snapshot): Promise<void>;
  deleteSnapshot(id: string): Promise<void>;
  pruneAutoSnapshots(keep: number): Promise<void>;
}

interface CampaignRow {
  key: string;
  data: Campaign;
}

class EldoriaDb extends Dexie {
  campaign!: Table<CampaignRow, string>;
  snapshots!: Table<Snapshot, string>;
  constructor() {
    super('eldoria');
    this.version(1).stores({
      campaign: 'key',
      snapshots: 'id, createdAt',
    });
  }
}

export class IndexedDbStorage implements StorageAdapter {
  private db = new EldoriaDb();

  async loadCampaign() {
    const row = await this.db.campaign.get('current');
    return row?.data ?? null;
  }
  async saveCampaign(c: Campaign) {
    await this.db.campaign.put({ key: 'current', data: c });
  }
  async listSnapshots() {
    const all = await this.db.snapshots.orderBy('createdAt').reverse().toArray();
    return all.map(({ data: _d, ...meta }) => meta);
  }
  async getSnapshot(id: string) {
    return (await this.db.snapshots.get(id)) ?? null;
  }
  async saveSnapshot(s: Snapshot) {
    await this.db.snapshots.put(s);
  }
  async deleteSnapshot(id: string) {
    await this.db.snapshots.delete(id);
  }
  async pruneAutoSnapshots(keep: number) {
    // IndexedDB indiziert Booleans nicht – daher Filter im Speicher
    const list = (await this.db.snapshots.toArray()).filter((s) => s.auto);
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const remove = list.slice(keep).map((s) => s.id);
    if (remove.length) await this.db.snapshots.bulkDelete(remove);
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* ignorieren */
  }
  return false;
}
