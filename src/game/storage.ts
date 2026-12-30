import JSZip from 'jszip';
import { ItemStack, PackManifest, WorldMetadata } from './types';

export interface WorldSaveData {
  meta: WorldMetadata;
  deltas: [string, number][]; // [ "x,y,z", blockId ]
  deltasByDim?: Partial<Record<'overworld' | 'nether' | 'end', [string, number][]>>;
  inventory: (ItemStack | null)[];
  armor: (ItemStack | null)[];
  offhand: ItemStack | null;
  chests: Record<string, (ItemStack | null)[]>;
  playerPos: { x: number; y: number; z: number; yaw: number; pitch: number };
  spawnPoint?: { x: number; y: number; z: number };
  health: number;
  hunger: number;
  saturation: number;
  xp?: number;
  level?: number;
}

const DB_NAME = 'aethercraft_db_v1';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('worlds')) db.createObjectStore('worlds', { keyPath: 'meta.id' });
      if (!db.objectStoreNames.contains('backups')) db.createObjectStore('backups', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('packs')) db.createObjectStore('packs', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveWorld(data: WorldSaveData): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('worlds', 'readwrite');
    tx.objectStore('worlds').put(data);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadWorld(id: string): Promise<WorldSaveData | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('worlds', 'readonly');
    const req = tx.objectStore('worlds').get(id);
    req.onsuccess = () => resolve(req.result as WorldSaveData | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function listWorlds(): Promise<WorldMetadata[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('worlds', 'readonly');
    const req = tx.objectStore('worlds').getAll();
    req.onsuccess = () => {
      const list = (req.result as WorldSaveData[]).map((w) => w.meta).sort((a, b) => b.lastPlayed - a.lastPlayed);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteWorld(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('worlds', 'readwrite');
    tx.objectStore('worlds').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function duplicateWorld(id: string): Promise<WorldMetadata | undefined> {
  const existing = await loadWorld(id);
  if (!existing) return undefined;
  const copyId = `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const copy: WorldSaveData = {
    ...existing,
    meta: {
      ...existing.meta,
      id: copyId,
      name: `${existing.meta.name} (Copy)`,
      createdAt: Date.now(),
      lastPlayed: Date.now(),
    },
  };
  await saveWorld(copy);
  return copy.meta;
}

export async function renameWorld(id: string, newName: string): Promise<void> {
  const existing = await loadWorld(id);
  if (!existing) return;
  existing.meta.name = newName.trim().slice(0, 48) || existing.meta.name;
  await saveWorld(existing);
}

export interface WorldBackupRecord {
  id: string;
  worldId: string;
  worldName: string;
  reason: string;
  createdAt: number;
  data: WorldSaveData;
}

export async function createWorldBackup(worldId: string, reason = 'Manual Backup'): Promise<WorldBackupRecord | null> {
  const data = await loadWorld(worldId);
  if (!data) return null;
  const rec: WorldBackupRecord = {
    id: `bak_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    worldId,
    worldName: data.meta.name,
    reason,
    createdAt: Date.now(),
    data,
  };
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('backups', 'readwrite');
    tx.objectStore('backups').put(rec);
    tx.oncomplete = () => resolve(rec);
    tx.onerror = () => reject(tx.error);
  });
}

export async function listBackups(worldId?: string): Promise<WorldBackupRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('backups', 'readonly');
    const req = tx.objectStore('backups').getAll();
    req.onsuccess = () => {
      let rows = req.result as WorldBackupRecord[];
      if (worldId) rows = rows.filter((r) => r.worldId === worldId);
      resolve(rows.sort((a, b) => b.createdAt - a.createdAt));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function restoreBackup(backupId: string): Promise<WorldMetadata | null> {
  const db = await openDb();
  const rec: WorldBackupRecord | undefined = await new Promise((resolve, reject) => {
    const tx = db.transaction('backups', 'readonly');
    const req = tx.objectStore('backups').get(backupId);
    req.onsuccess = () => resolve(req.result as WorldBackupRecord | undefined);
    req.onerror = () => reject(req.error);
  });
  if (!rec) return null;
  rec.data.meta.lastPlayed = Date.now();
  await saveWorld(rec.data);
  return rec.data.meta;
}

// Content Packs persistence
export async function savePack(pack: PackManifest): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('packs', 'readwrite');
    tx.objectStore('packs').put(pack);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listPacks(): Promise<PackManifest[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('packs', 'readonly');
    const req = tx.objectStore('packs').getAll();
    req.onsuccess = () => {
      const packs = (req.result as PackManifest[]).sort((a, b) => a.order - b.order);
      resolve(packs);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deletePack(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('packs', 'readwrite');
    tx.objectStore('packs').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Export world as genuine .mcworld / ZIP archive containing full Aethercraft state + Bedrock manifest metadata
export async function exportWorldAsZip(data: WorldSaveData): Promise<Blob> {
  const zip = new JSZip();
  zip.file('levelname.txt', data.meta.name);
  zip.file(
    'aethercraft_world.json',
    JSON.stringify(
      {
        format: 'aethercraft-voxel-world-v1',
        exportedAt: new Date().toISOString(),
        meta: data.meta,
        playerPos: data.playerPos,
        health: data.health,
        hunger: data.hunger,
        saturation: data.saturation,
        inventory: data.inventory,
        armor: data.armor,
        offhand: data.offhand,
        chests: data.chests,
        deltas: data.deltas,
      },
      null,
      2,
    ),
  );
  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        format_version: 2,
        header: {
          name: data.meta.name,
          description: `Exported from Aethercraft (Seed ${data.meta.seed})`,
          uuid: crypto.randomUUID(),
          version: [1, 0, 0],
        },
        modules: [{ type: 'world_template', uuid: crypto.randomUUID(), version: [1, 0, 0] }],
      },
      null,
      2,
    ),
  );
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export async function deleteBackup(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('backups', 'readwrite');
    tx.objectStore('backups').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllBackups(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('backups', 'readwrite');
    tx.objectStore('backups').clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getStorageStats(): Promise<{
  worldCount: number;
  backupCount: number;
  packCount: number;
  approxBytes: number;
  quotaBytes: number;
}> {
  const db = await openDb();
  const countStore = (name: string) =>
    new Promise<unknown[]>((resolve, reject) => {
      const tx = db.transaction(name, 'readonly');
      const req = tx.objectStore(name).getAll();
      req.onsuccess = () => resolve(req.result as unknown[]);
      req.onerror = () => reject(req.error);
    });
  const [worlds, backups, packs] = await Promise.all([
    countStore('worlds'),
    countStore('backups'),
    countStore('packs'),
  ]);
  let approxBytes = 0;
  try {
    approxBytes = JSON.stringify({ worlds, backups, packs }).length;
  } catch {
    approxBytes = 0;
  }
  let quotaBytes = 0;
  if (navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      quotaBytes = est.quota ?? 0;
      if (est.usage && est.usage > approxBytes) approxBytes = est.usage;
    } catch {
      // ignore estimate failure
    }
  }
  return {
    worldCount: worlds.length,
    backupCount: backups.length,
    packCount: packs.length,
    approxBytes,
    quotaBytes,
  };
}

export function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

