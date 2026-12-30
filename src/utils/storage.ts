import type { WorkbookState } from '../types';

const DB_NAME = 'gamesheet_enricher_db';
const STORE_NAME = 'workbooks';
const RECORD_KEY = 'active_workbook';
const LEGACY_LS_KEY = 'gamesheet_enricher_workbook_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadSavedWorkbook(): Promise<WorkbookState | null> {
  try {
    const db = await openDb();
    const result = await new Promise<WorkbookState | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => resolve((req.result as WorkbookState | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (result && Array.isArray(result.rows)) {
      return result;
    }
  } catch {
    // Fallback to legacy localStorage
  }

  try {
    const legacy = localStorage.getItem(LEGACY_LS_KEY);
    if (!legacy) return null;
    const parsed = JSON.parse(legacy) as WorkbookState;
    if (parsed && Array.isArray(parsed.rows)) {
      return parsed;
    }
  } catch {
    // Ignore parse errors
  }

  return null;
}

export async function saveWorkbookState(workbook: WorkbookState | null): Promise<void> {
  if (!workbook) {
    try {
      localStorage.removeItem(LEGACY_LS_KEY);
    } catch {
      // Ignore
    }
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(RECORD_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      db.close();
    } catch {
      // Ignore
    }
    return;
  }

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(workbook, RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
    // Remove legacy localStorage copy once IndexedDB succeeds so it won't hold stale state
    try {
      localStorage.removeItem(LEGACY_LS_KEY);
    } catch {
      // Ignore
    }
    return;
  } catch {
    // Fallback to localStorage for environments without IndexedDB
  }

  try {
    localStorage.setItem(LEGACY_LS_KEY, JSON.stringify(workbook));
  } catch {
    // Ignore quota exceeded
  }
}
