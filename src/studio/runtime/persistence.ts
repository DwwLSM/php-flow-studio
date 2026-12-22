/**
 * Studio persistence — IndexedDB holds the project files, the browser cookie
 * jar and binary snapshots of the virtual databases (\/persist/dbs/*).
 * Deliberately tiny and dependency-free so the settings menu can reset the
 * virtual database without loading the PHP-Wasm runtime.
 */
const DB_NAME = 'php-flow-studio-studio';
const DB_VERSION = 1;

export interface StudioProjectData {
  files: Record<string, string>;
  fileOrder: string[];
  folders?: string[];
  openTabs: string[];
  activeTab: string;
  templateId: string;
  savedAt?: number;
}

const resetListeners = new Set<() => void>();

/** Runtime hook: called when the virtual database is reset from the settings menu. */
export function onVirtualDbReset(fn: () => void): () => void {
  resetListeners.add(fn);
  return () => {
    resetListeners.delete(fn);
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('dbFiles')) db.createObjectStore('dbFiles');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

function withStore<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        let result: T;
        let done = false;
        req.onsuccess = () => {
          result = req.result as T;
          if (mode === 'readonly') {
            done = true;
            db.close();
            resolve(result);
          }
        };
        req.onerror = () => {
          if (!done) {
            done = true;
            db.close();
            reject(req.error || new Error('IndexedDB request failed'));
          }
        };
        tx.oncomplete = () => {
          if (!done) {
            done = true;
            db.close();
            resolve(result);
          }
        };
        tx.onerror = () => {
          if (!done) {
            done = true;
            db.close();
            reject(tx.error || req.error || new Error('IndexedDB transaction failed'));
          }
        };
      }),
  );
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    return await withStore<T | undefined>('kv', 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
  } catch {
    return undefined;
  }
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  try {
    await withStore('kv', 'readwrite', (s) => s.put(value, key));
  } catch {
    // storage may be unavailable (private mode); persistence is optional
  }
}

export async function loadProject(): Promise<StudioProjectData | undefined> {
  const data = await kvGet<StudioProjectData>('project');
  if (!data || typeof data !== 'object' || !data.files || typeof data.files !== 'object') return undefined;
  return data;
}

export async function saveProject(data: StudioProjectData): Promise<void> {
  await kvSet('project', data);
}

export async function loadCookies(): Promise<Record<string, string>> {
  const c = await kvGet<Record<string, string>>('cookies');
  return c && typeof c === 'object' ? c : {};
}

export async function saveCookies(cookies: Record<string, string>): Promise<void> {
  await kvSet('cookies', cookies);
}

export async function loadDbFiles(): Promise<Record<string, Uint8Array | string>> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('dbFiles', 'readonly');
      const store = tx.objectStore('dbFiles');
      const out: Record<string, Uint8Array | string> = {};
      const req = store.openCursor();
      req.onsuccess = () => {
        const cur = req.result;
        if (cur) {
          out[String(cur.key)] = cur.value as Uint8Array | string;
          cur.continue();
        }
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => {
        db.close();
        resolve(out);
      };
      tx.onabort = () => {
        db.close();
        resolve(out);
      };
    });
  } catch {
    return {};
  }
}

export async function saveDbFiles(entries: Record<string, Uint8Array | string>): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('dbFiles', 'readwrite');
      const store = tx.objectStore('dbFiles');
      store.clear();
      for (const [k, v] of Object.entries(entries)) store.put(v, k);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // ignore: persistence is best-effort
  }
}

export async function clearDbFiles(): Promise<void> {
  await saveDbFiles({});
}

/** Deletes virtual database snapshots (IndexedDB + live runtime when loaded). */
export async function resetVirtualDatabase(): Promise<void> {
  await clearDbFiles();
  for (const fn of resetListeners) {
    try {
      fn();
    } catch {
      // keep resetting the rest
    }
  }
}
