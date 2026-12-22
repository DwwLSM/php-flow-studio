/**
 * Studio persistence — IndexedDB holds every saved project, the per-project
 * browser cookie jar and binary snapshots of each project's virtual databases.
 * Deliberately tiny and dependency-free so the settings menu can reset the
 * virtual database without loading the PHP-Wasm runtime.
 *
 * Schema v2 (multi-project):
 *   projects  : id -> ProjectRecord (files, tabs, templateId, timestamps)
 *   projectDb : id -> { "/persist/…": bytes | string }  (dbs + sessions.json)
 *   kv        : "activeProjectId", "cookies:<id>"
 *   kv/dbFiles (v1 legacy store): read once by loadLegacyWorkspace(), then cleared
 */
import type { ProjectRecord, ProjectSummary } from '../projects';

const DB_NAME = 'php-flow-studio-studio';
const DB_VERSION = 2;

export interface StudioProjectData {
  files: Record<string, string>;
  fileOrder: string[];
  folders?: string[];
  openTabs: string[];
  activeTab: string;
  templateId: string;
  savedAt?: number;
}

export interface LegacyWorkspace {
  project: StudioProjectData;
  cookies: Record<string, string>;
  db: Record<string, Uint8Array | string>;
}

type DbSnapshot = Record<string, Uint8Array | string>;

const resetListeners = new Set<() => void>();

/** Runtime hook: called when the active project's virtual database is reset. */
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
      // v1 store kept for one-time migration of the single-workspace layout.
      if (!db.objectStoreNames.contains('dbFiles')) db.createObjectStore('dbFiles');
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects');
      if (!db.objectStoreNames.contains('projectDb')) db.createObjectStore('projectDb');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

function withStore<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        let result: T;
        let settled = false;
        const finish = (err?: unknown) => {
          if (settled) return;
          settled = true;
          try {
            db.close();
          } catch {
            // ignore close errors
          }
          if (err) reject(err);
          else resolve(result);
        };
        try {
          const tx = db.transaction(store, mode);
          const req = fn(tx.objectStore(store));
          req.onsuccess = () => {
            result = req.result as T;
            if (mode === 'readonly') finish();
          };
          req.onerror = () => finish(req.error || new Error('IndexedDB request failed'));
          tx.oncomplete = () => finish();
          tx.onerror = () => finish(tx.error || req.error || new Error('IndexedDB transaction failed'));
          tx.onabort = () => finish(tx.error || new Error('IndexedDB transaction aborted'));
        } catch (err) {
          finish(err);
        }
      }),
  );
}

/** Serialises every persistence operation so writes never overtake each other. */
let queue: Promise<unknown> = Promise.resolve();
function serialise<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function kvGetRaw<T>(key: string): Promise<T | undefined> {
  try {
    return await withStore<T | undefined>('kv', 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
  } catch {
    return undefined;
  }
}

async function kvSetRaw(key: string, value: unknown): Promise<void> {
  try {
    await withStore('kv', 'readwrite', (s) => s.put(value, key));
  } catch {
    // storage may be unavailable (private mode); persistence is optional
  }
}

async function kvDelRaw(key: string): Promise<void> {
  try {
    await withStore('kv', 'readwrite', (s) => s.delete(key));
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------- projects

export function listProjects(): Promise<ProjectSummary[]> {
  return serialise(async () => {
    try {
      const records = await withStore<ProjectRecord[]>('projects', 'readonly', (s) => s.getAll());
      const out: ProjectSummary[] = [];
      for (const r of records || []) {
        if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.files) continue;
        out.push({ id: r.id, name: r.name || r.id, createdAt: r.createdAt || 0, updatedAt: r.updatedAt || 0, templateId: r.templateId || 'blank' });
      }
      return out.sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.name.localeCompare(b.name));
    } catch {
      return [];
    }
  });
}

export function getProject(id: string): Promise<ProjectRecord | undefined> {
  return serialise(async () => {
    try {
      const r = await withStore<ProjectRecord | undefined>('projects', 'readonly', (s) => s.get(id) as IDBRequest<ProjectRecord | undefined>);
      if (!r || typeof r !== 'object' || !r.files || typeof r.files !== 'object') return undefined;
      return r;
    } catch {
      return undefined;
    }
  });
}

export function putProject(record: ProjectRecord): Promise<void> {
  return serialise(async () => {
    try {
      await withStore('projects', 'readwrite', (s) => s.put(record, record.id));
    } catch {
      // persistence is best-effort
    }
  });
}

export function deleteProjectRecord(id: string): Promise<void> {
  return serialise(async () => {
    try {
      await withStore('projects', 'readwrite', (s) => s.delete(id));
      await withStore('projectDb', 'readwrite', (s) => s.delete(id));
      await kvDelRaw('cookies:' + id);
    } catch {
      // ignore
    }
  });
}

// ------------------------------------------------------------ project DB

export function loadProjectDb(id: string): Promise<DbSnapshot> {
  return serialise(async () => {
    try {
      const data = await withStore<DbSnapshot | undefined>('projectDb', 'readonly', (s) => s.get(id) as IDBRequest<DbSnapshot | undefined>);
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  });
}

export function saveProjectDb(id: string, entries: DbSnapshot): Promise<void> {
  return serialise(async () => {
    if (!id) return;
    try {
      if (Object.keys(entries).length === 0) {
        await withStore('projectDb', 'readwrite', (s) => s.delete(id));
      } else {
        await withStore('projectDb', 'readwrite', (s) => s.put(entries, id));
      }
    } catch {
      // ignore: persistence is best-effort
    }
  });
}

export function clearProjectDb(id: string): Promise<void> {
  return saveProjectDb(id, {});
}

// ------------------------------------------------------------ cookies / active

export function loadCookies(projectId: string): Promise<Record<string, string>> {
  return serialise(async () => {
    const c = await kvGetRaw<Record<string, string>>('cookies:' + projectId);
    return c && typeof c === 'object' ? c : {};
  });
}

export function saveCookies(projectId: string, cookies: Record<string, string>): Promise<void> {
  if (!projectId) return Promise.resolve();
  return serialise(() => kvSetRaw('cookies:' + projectId, cookies));
}

export function getActiveProjectId(): Promise<string | null> {
  return serialise(async () => {
    const id = await kvGetRaw<unknown>('activeProjectId');
    return typeof id === 'string' && id ? id : null;
  });
}

export function setActiveProjectId(id: string): Promise<void> {
  return serialise(() => kvSetRaw('activeProjectId', id));
}

// --------------------------------------------------------------- migration

/** Reads the v1 single-workspace record, cookie jar and db snapshot (if any). */
export function loadLegacyWorkspace(): Promise<LegacyWorkspace | null> {
  return serialise(async () => {
    const project = await kvGetRaw<StudioProjectData>('project');
    if (!project || typeof project !== 'object' || !project.files || typeof project.files !== 'object') return null;
    const cookiesRaw = await kvGetRaw<Record<string, string>>('cookies');
    const cookies = cookiesRaw && typeof cookiesRaw === 'object' ? cookiesRaw : {};
    const db: DbSnapshot = {};
    try {
      const entries = await new Promise<DbSnapshot>((resolve) => {
        openDb()
          .then((d) => {
            const out: DbSnapshot = {};
            const tx = d.transaction('dbFiles', 'readonly');
            const req = tx.objectStore('dbFiles').openCursor();
            req.onsuccess = () => {
              const cur = req.result;
              if (cur) {
                out[String(cur.key)] = cur.value as Uint8Array | string;
                cur.continue();
              }
            };
            tx.oncomplete = () => {
              d.close();
              resolve(out);
            };
            tx.onerror = () => {
              d.close();
              resolve(out);
            };
            tx.onabort = () => {
              d.close();
              resolve(out);
            };
          })
          .catch(() => resolve({}));
      });
      Object.assign(db, entries);
    } catch {
      // no snapshots
    }
    return { project, cookies, db };
  });
}

export function clearLegacyWorkspace(): Promise<void> {
  return serialise(async () => {
    try {
      await kvDelRaw('project');
      await kvDelRaw('cookies');
      await withStore('dbFiles', 'readwrite', (s) => s.clear());
    } catch {
      // ignore
    }
  });
}

// ---------------------------------------------------------------- settings

/**
 * Deletes the active project's virtual database snapshots (IndexedDB + live
 * runtime when loaded). Other projects keep their data.
 */
export async function resetVirtualDatabase(): Promise<void> {
  const activeId = await getActiveProjectId();
  if (activeId) {
    await clearProjectDb(activeId);
  } else {
    await serialise(async () => {
      try {
        await withStore('dbFiles', 'readwrite', (s) => s.clear());
      } catch {
        // ignore
      }
    });
  }
  for (const fn of [...resetListeners]) {
    try {
      fn();
    } catch {
      // keep resetting the rest
    }
  }
}
