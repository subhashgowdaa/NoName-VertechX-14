import type { OfflineMetadataRecord, OfflineSyncQueueItem } from '../types/ghostPaper';

const DB_NAME = 'ghost_paper_offline_db';
const DB_VERSION = 1;
const META_STORE = 'metadata';
const QUEUE_STORE = 'sync_queue';

const MEMORY_META = new Map<string, OfflineMetadataRecord>();
let memoryQueue: OfflineSyncQueueItem[] = [];

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'centreId' });
        }
        if (!db.objectStoreNames.contains(QUEUE_STORE)) {
          db.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOfflineMetadata(record: OfflineMetadataRecord): Promise<void> {
  MEMORY_META.set(record.centreId, record);
  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(META_STORE, 'readwrite');
    tx.objectStore(META_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function loadOfflineMetadata(
  centreId: string
): Promise<OfflineMetadataRecord | null> {
  const db = await openDatabase();
  if (!db) {
    return MEMORY_META.get(centreId) ?? null;
  }

  return new Promise((resolve) => {
    const tx = db.transaction(META_STORE, 'readonly');
    const req = tx.objectStore(META_STORE).get(centreId);
    req.onsuccess = () => {
      resolve((req.result as OfflineMetadataRecord | undefined) ?? MEMORY_META.get(centreId) ?? null);
    };
    req.onerror = () => resolve(MEMORY_META.get(centreId) ?? null);
  });
}

export async function enqueueOfflineSyncEvent(item: OfflineSyncQueueItem): Promise<OfflineSyncQueueItem[]> {
  memoryQueue = [item, ...memoryQueue.filter((q) => q.id !== item.id)];
  const db = await openDatabase();
  if (!db) return memoryQueue;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    tx.objectStore(QUEUE_STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });

  return listOfflineSyncQueue();
}

export async function listOfflineSyncQueue(): Promise<OfflineSyncQueueItem[]> {
  const db = await openDatabase();
  if (!db) return memoryQueue;

  return new Promise((resolve) => {
    const tx = db.transaction(QUEUE_STORE, 'readonly');
    const req = tx.objectStore(QUEUE_STORE).getAll();
    req.onsuccess = () => {
      const items = (req.result as OfflineSyncQueueItem[] | undefined) ?? [];
      resolve(items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    };
    req.onerror = () => resolve(memoryQueue);
  });
}

export async function clearOfflineSyncQueue(): Promise<void> {
  memoryQueue = [];
  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    tx.objectStore(QUEUE_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
