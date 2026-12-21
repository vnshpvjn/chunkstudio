import type {
  BreakStrictness,
  DelimiterPlacement,
  LimitUnit,
  SplitMode,
} from './losslessSplitter';

export type HistorySourceType = 'paste' | 'upload' | 'sample';

export interface HistorySettingsSnapshot {
  mode: SplitMode;
  unit: LimitUnit;
  maxLimit: number;
  overlapChars: number;
  breakStrictness: BreakStrictness;
  equalParts: number;
  linesPerChunk: number;
  customDelimiter: string;
  delimiterPlacement: DelimiterPlacement;
  headingMaxLevel: 1 | 2 | 3;
  packToLimit: boolean;
  includeFileHeader: boolean;
  includeFileNameInHeader: boolean;
  splitNamePattern: string;
  addChatWrapper: boolean;
  autoRepairFences: boolean;
}

export interface HistoryEntry {
  id: string;
  title: string;
  fileName: string;
  content: string;
  checksum: string;
  charCount: number;
  byteCount: number;
  wordCount: number;
  lineCount: number;
  partsCount: number;
  sourceType: HistorySourceType;
  settings: HistorySettingsSnapshot;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

const DB_NAME = 'chunkstudio_history_db';
const DB_VERSION = 1;
const STORE_NAME = 'entries';
const MAX_ACTIVE_ENTRIES = 200;

let memoryFallback: HistoryEntry[] = [];
let dbPromise: Promise<IDBDatabase | null> | null = null;

function hasIndexedDB(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openHistoryDB(): Promise<IDBDatabase | null> {
  if (!hasIndexedDB()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
          store.createIndex('archived', 'archived', { unique: false });
          store.createIndex('checksum', 'checksum', { unique: false });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        resolve(null);
      };

      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export function createHistoryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `hist_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function deriveHistoryTitle(fileName: string, content: string): string {
  const cleanName = fileName.trim();
  if (cleanName) return cleanName;
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.replace(/^[#>*\-\s]+/, '').trim();
    if (trimmed) {
      return trimmed.length > 56 ? `${trimmed.slice(0, 56).trim()}…` : trimmed;
    }
  }
  return 'Untitled note';
}

function sortEntries(entries: HistoryEntry[]): HistoryEntry[] {
  return [...entries].sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getAllHistoryEntries(): Promise<HistoryEntry[]> {
  const db = await openHistoryDB();
  if (!db) {
    return sortEntries(memoryFallback);
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const result = Array.isArray(req.result) ? (req.result as HistoryEntry[]) : [];
        resolve(sortEntries(result));
      };
      req.onerror = () => resolve(sortEntries(memoryFallback));
    } catch {
      resolve(sortEntries(memoryFallback));
    }
  });
}

export async function saveHistoryEntry(entry: HistoryEntry): Promise<HistoryEntry[]> {
  const db = await openHistoryDB();
  if (!db) {
    const idx = memoryFallback.findIndex((item) => item.id === entry.id);
    if (idx >= 0) {
      memoryFallback[idx] = entry;
    } else {
      memoryFallback.unshift(entry);
    }
    memoryFallback = trimActiveEntries(sortEntries(memoryFallback));
    return [...memoryFallback];
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });

  const all = await getAllHistoryEntries();
  const active = all.filter((e) => !e.archived);
  if (active.length > MAX_ACTIVE_ENTRIES) {
    const toRemove = active.slice(MAX_ACTIVE_ENTRIES).map((e) => e.id);
    await deleteHistoryEntries(toRemove);
    return getAllHistoryEntries();
  }
  return all;
}

function trimActiveEntries(sorted: HistoryEntry[]): HistoryEntry[] {
  let activeCount = 0;
  return sorted.filter((entry) => {
    if (entry.archived) return true;
    activeCount += 1;
    return activeCount <= MAX_ACTIVE_ENTRIES;
  });
}

export async function setHistoryArchived(
  ids: string[],
  archived: boolean
): Promise<HistoryEntry[]> {
  if (!ids.length) return getAllHistoryEntries();
  const idSet = new Set(ids);
  const db = await openHistoryDB();

  if (!db) {
    memoryFallback = memoryFallback.map((item) =>
      idSet.has(item.id) ? { ...item, archived, updatedAt: item.updatedAt } : item
    );
    return sortEntries(memoryFallback);
  }

  const all = await getAllHistoryEntries();
  const targets = all.filter((item) => idSet.has(item.id));
  if (!targets.length) return all;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const item of targets) {
        store.put({ ...item, archived, updatedAt: item.updatedAt });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });

  return getAllHistoryEntries();
}

export async function deleteHistoryEntries(ids: string[]): Promise<HistoryEntry[]> {
  if (!ids.length) return getAllHistoryEntries();
  const idSet = new Set(ids);
  const db = await openHistoryDB();

  if (!db) {
    memoryFallback = memoryFallback.filter((item) => !idSet.has(item.id));
    return sortEntries(memoryFallback);
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const id of idSet) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });

  return getAllHistoryEntries();
}

export async function clearArchivedHistory(): Promise<HistoryEntry[]> {
  const all = await getAllHistoryEntries();
  const archivedIds = all.filter((e) => e.archived).map((e) => e.id);
  if (!archivedIds.length) return all;
  return deleteHistoryEntries(archivedIds);
}

export async function clearAllHistory(): Promise<HistoryEntry[]> {
  const db = await openHistoryDB();
  memoryFallback = [];
  if (!db) return [];

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });

  return [];
}

/**
 * Expires all script-accessible cookies on the current host/path.
 */
export function clearBrowserCookies(): number {
  if (typeof document === 'undefined' || !document.cookie) return 0;
  const cookies = document.cookie.split(';');
  let cleared = 0;
  for (const raw of cookies) {
    const eqPos = raw.indexOf('=');
    const name = (eqPos >= 0 ? raw.slice(0, eqPos) : raw).trim();
    if (!name) continue;
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    cleared += 1;
  }
  return cleared;
}
