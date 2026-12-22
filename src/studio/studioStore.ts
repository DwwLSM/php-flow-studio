import { create } from 'zustand';
import { studioRuntime, type AdminQueryResult, type DbInfo, type PhpError, type SchemaDb, type SqlLogEntry } from './runtime/phpRuntime';
import { loadCookies, loadProject, onVirtualDbReset, resetVirtualDatabase, saveCookies, saveProject } from './runtime/persistence';
import { applySetCookies, parseUrl, resolveUrl } from './runtime/url';
import { inlinePreviewAssets, textDocument } from './runtime/html';
import { templateById } from './templates';
import { buildSchemaSql, createZip, downloadBlob } from './export';
import { st } from './studioI18n';
import { useAppStore } from '../state/store';

export interface RequestHop {
  method: string;
  path: string;
  status: number;
  location: string | null;
  ms: number;
  kind: 'php' | 'static' | 'error';
}
export interface Transaction {
  id: number;
  hops: RequestHop[];
  time: number;
  queries: SqlLogEntry[];
  errors: PhpError[];
  session: Record<string, string> | null;
}
export type SidebarTab = 'explorer' | 'database' | 'templates';
export type PanelTab = 'requests' | 'sql' | 'state' | 'errors';
export interface ToastState {
  tone: 'ok' | 'info' | 'error';
  text: string;
  nonce: number;
}
export interface CursorPos {
  line: number;
  col: number;
}

export function languageOfFile(path: string): string {
  if (path.endsWith('.php')) return 'PHP';
  if (path.endsWith('.html') || path.endsWith('.htm')) return 'HTML';
  if (path.endsWith('.css')) return 'CSS';
  if (path.endsWith('.js') || path.endsWith('.mjs')) return 'JavaScript';
  if (path.endsWith('.sql')) return 'SQL';
  if (path.endsWith('.json')) return 'JSON';
  return 'Plain text';
}

function toastText(key: Parameters<typeof st>[1]): string {
  return st(useAppStore.getState().language, key);
}

let persistTimer: number | null = null;
let txSeq = 1;
let resetHooked = false;

export interface StudioState {
  ready: boolean;
  booting: boolean;
  bootError: string | null;

  files: Record<string, string>;
  fileOrder: string[];
  folders: string[];
  openTabs: string[];
  activeTab: string;
  dirty: Record<string, boolean>;
  templateId: string;
  editorEpoch: number;

  url: string;
  method: string;
  doc: string;
  docNonce: number;
  docStatus: number;
  history: { url: string; method: string }[];
  histIndex: number;
  navBusy: boolean;

  transactions: Transaction[];
  sqlLog: SqlLogEntry[];
  session: Record<string, string>;
  cookies: Record<string, string>;
  errors: PhpError[];
  dbInfo: DbInfo[];

  sidebarTab: SidebarTab;
  sidebarOpen: boolean;
  panelOpen: boolean;
  panelTab: PanelTab;
  mobilePreview: boolean;
  previewWidth: number;
  sidebarWidth: number;
  panelHeight: number;
  cursor: CursorPos;
  jump: { file: string; line: number; nonce: number } | null;
  toast: ToastState | null;
  lastSavedAt: number;

  init: () => Promise<void>;
  retryInit: () => void;
  jumpToLine: (file: string, line: number) => void;
  setFile: (path: string, content: string) => void;
  createFile: (path: string) => void;
  createFolder: (path: string) => void;
  renameFile: (oldPath: string, newPath: string) => void;
  deleteFile: (path: string) => void;
  openFile: (path: string) => void;
  closeTab: (path: string) => void;
  persistNow: () => void;
  persistSoon: () => void;
  markSaved: () => void;

  navigate: (url: string, opts?: { method?: string; post?: [string, string][]; push?: boolean; keepIndex?: number }) => Promise<void>;
  reload: () => Promise<void>;
  back: () => Promise<void>;
  forward: () => Promise<void>;
  setUrl: (url: string) => void;

  refreshDbInfo: () => Promise<void>;
  runSql: (dbId: string, sql: string) => Promise<AdminQueryResult>;
  resetDatabase: () => Promise<void>;
  exportSchema: () => Promise<void>;
  exportZip: () => Promise<void>;
  loadTemplate: (id: string) => Promise<void>;

  setSidebarTab: (tab: SidebarTab) => void;
  setPanelOpen: (open: boolean) => void;
  setPanelTab: (tab: PanelTab) => void;
  setMobilePreview: (v: boolean) => void;
  setPreviewWidth: (px: number) => void;
  setSidebarWidth: (px: number) => void;
  setPanelHeight: (px: number) => void;
  nudgePreviewWidth: (delta: number) => void;
  nudgeSidebarWidth: (delta: number) => void;
  nudgePanelHeight: (delta: number) => void;
  setCursor: (pos: CursorPos) => void;
  showToast: (tone: ToastState['tone'], text: string) => void;
  clearToast: (nonce: number) => void;
}

export const useStudioStore = create<StudioState>()((set, get) => ({
  ready: false,
  booting: false,
  bootError: null,

  files: {},
  fileOrder: [],
  folders: [],
  openTabs: [],
  activeTab: '',
  dirty: {},
  templateId: 'guestbook',
  editorEpoch: 0,

  url: '/index.php',
  method: 'GET',
  doc: '',
  docNonce: 0,
  docStatus: 200,
  history: [],
  histIndex: -1,
  navBusy: false,

  transactions: [],
  sqlLog: [],
  session: {},
  cookies: {},
  errors: [],
  dbInfo: [],

  sidebarTab: 'explorer',
  sidebarOpen: true,
  panelOpen: true,
  panelTab: 'requests',
  mobilePreview: false,
  previewWidth: 440,
  sidebarWidth: 232,
  panelHeight: 188,
  cursor: { line: 1, col: 1 },
  jump: null,
  toast: null,
  lastSavedAt: 0,

  retryInit: () => {
    set({ bootError: null });
    void get().init();
  },

  jumpToLine: (file, line) => {
    if (file && get().files[file] !== undefined) get().openFile(file);
    set({ jump: { file: file || get().activeTab, line: Math.max(1, line), nonce: Date.now() } });
  },

  init: async () => {
    if (get().ready || get().booting) return;
    set({ booting: true, bootError: null });
    try {
      const [saved, cookies] = await Promise.all([loadProject(), loadCookies()]);
      let files: Record<string, string>;
      let order: string[];
      let folders: string[];
      let openTabs: string[];
      let activeTab: string;
      let templateId: string;
      if (saved && Object.keys(saved.files).length > 0) {
        files = { ...saved.files };
        order = (saved.fileOrder || []).filter((p) => p in files);
        for (const k of Object.keys(files)) if (!order.includes(k)) order.push(k);
        folders = Array.isArray(saved.folders) ? saved.folders.filter((f) => typeof f === 'string') : [];
        openTabs = (saved.openTabs || []).filter((p) => p in files);
        activeTab = saved.activeTab && saved.activeTab in files ? saved.activeTab : openTabs[0] || order[0] || '';
        if (openTabs.length === 0 && activeTab) openTabs = [activeTab];
        templateId = saved.templateId || 'guestbook';
      } else {
        const t = templateById('guestbook');
        files = { ...t.files };
        order = [...t.order];
        folders = [];
        openTabs = [t.active];
        activeTab = t.active;
        templateId = t.id;
      }
      set({ files, fileOrder: order, folders, openTabs, activeTab, templateId, cookies });
      await studioRuntime.ensureLoaded();
      if (!resetHooked) {
        resetHooked = true;
        // Registered after the runtime's own reset hook, so an external reset
        // (settings gear → persistence) also refreshes the inspector.
        onVirtualDbReset(() => {
          void get().refreshDbInfo();
        });
      }
      set({ booting: false, ready: true });
      void get().refreshDbInfo();
      await get().navigate('/index.php', { push: true });
    } catch (err) {
      set({ booting: false, bootError: err instanceof Error ? err.message : String(err) });
    }
  },

  setFile: (path, content) => {
    if (get().files[path] === content) return;
    set((s) => ({ files: { ...s.files, [path]: content }, dirty: { ...s.dirty, [path]: true } }));
    get().persistSoon();
  },

  createFile: (rawPath) => {
    let path = rawPath.trim().replace(/\\/g, '/');
    if (!path) return;
    if (!path.startsWith('/')) path = '/' + path;
    path = path.replace(/\/{2,}/g, '/');
    if (path.endsWith('/')) return;
    if (get().files[path] !== undefined) {
      get().openFile(path);
      return;
    }
    set((s) => ({
      files: { ...s.files, [path]: '' },
      fileOrder: [...s.fileOrder, path],
      openTabs: s.openTabs.includes(path) ? s.openTabs : [...s.openTabs, path],
      activeTab: path,
      dirty: { ...s.dirty, [path]: false },
    }));
    get().persistSoon();
  },

  createFolder: (rawPath) => {
    let path = rawPath.trim().replace(/\\/g, '/');
    if (!path) return;
    if (!path.startsWith('/')) path = '/' + path;
    path = path.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
    if (!path) return;
    set((s) => ({ folders: s.folders.includes(path) ? s.folders : [...s.folders, path] }));
    get().persistSoon();
  },

  renameFile: (oldPath, rawNew) => {
    let next = rawNew.trim().replace(/\\/g, '/');
    if (!next) return;
    if (!next.startsWith('/')) next = '/' + next;
    next = next.replace(/\/{2,}/g, '/');
    if (next === oldPath) return;
    if (get().files[next] !== undefined || get().files[oldPath] === undefined) return;
    set((s) => {
      const files = { ...s.files };
      const content = files[oldPath];
      delete files[oldPath];
      files[next] = content;
      const dirty = { ...s.dirty };
      delete dirty[oldPath];
      return {
        files,
        fileOrder: s.fileOrder.map((p) => (p === oldPath ? next : p)),
        openTabs: s.openTabs.map((p) => (p === oldPath ? next : p)),
        activeTab: s.activeTab === oldPath ? next : s.activeTab,
        dirty,
      };
    });
    get().persistSoon();
  },

  deleteFile: (path) => {
    set((s) => {
      if (s.files[path] === undefined) return s;
      const files = { ...s.files };
      delete files[path];
      const dirty = { ...s.dirty };
      delete dirty[path];
      const fileOrder = s.fileOrder.filter((p) => p !== path);
      const openTabs = s.openTabs.filter((p) => p !== path);
      let activeTab = s.activeTab;
      if (activeTab === path) activeTab = openTabs[0] || fileOrder[0] || '';
      const nextTabs = activeTab && !openTabs.includes(activeTab) ? [activeTab, ...openTabs] : openTabs;
      return { files, fileOrder, openTabs: nextTabs, activeTab, dirty };
    });
    get().persistSoon();
  },

  openFile: (path) => {
    if (get().files[path] === undefined) return;
    set((s) => ({
      openTabs: s.openTabs.includes(path) ? s.openTabs : [...s.openTabs, path],
      activeTab: path,
    }));
    get().persistSoon();
  },

  closeTab: (path) => {
    set((s) => {
      const idx = s.openTabs.indexOf(path);
      if (idx < 0) return s;
      const openTabs = s.openTabs.filter((p) => p !== path);
      let activeTab = s.activeTab;
      if (activeTab === path) activeTab = openTabs[Math.min(idx, openTabs.length - 1)] || s.fileOrder[0] || '';
      const nextTabs = activeTab && !openTabs.includes(activeTab) ? [...openTabs, activeTab] : openTabs;
      return { openTabs: nextTabs, activeTab };
    });
    get().persistSoon();
  },

  persistNow: () => {
    const s = get();
    if (!s.ready) return;
    void saveProject({
      files: s.files,
      fileOrder: s.fileOrder,
      folders: s.folders,
      openTabs: s.openTabs,
      activeTab: s.activeTab,
      templateId: s.templateId,
      savedAt: Date.now(),
    });
  },

  persistSoon: () => {
    if (persistTimer) window.clearTimeout(persistTimer);
    persistTimer = window.setTimeout(() => {
      persistTimer = null;
      get().persistNow();
    }, 350);
  },

  markSaved: () => {
    set({ dirty: {}, lastSavedAt: Date.now() });
    get().persistNow();
  },

  navigate: async (rawUrl, opts = {}) => {
    const s = get();
    if (!s.ready) return;
    const startParsed = parseUrl(rawUrl);
    const startUrl = startParsed.raw;
    const startMethod = (opts.method || 'GET').toUpperCase();
    const txId = txSeq++;
    const hops: RequestHop[] = [];
    const txQueries: SqlLogEntry[] = [];
    const txErrors: PhpError[] = [];
    const jar: Record<string, string> = { ...get().cookies };
    let method = startMethod;
    let currentUrl = startUrl;
    let post: [string, string][] | undefined = opts.post;
    let body = '';
    let status = 200;
    let isHtml = true;
    let session: Record<string, string> | null = null;
    set({ navBusy: true });
    try {
      for (let hop = 0; hop < 6; hop++) {
        const parsed = parseUrl(currentUrl);
        const result = await studioRuntime.request({
          method,
          path: parsed.path,
          get: parsed.query,
          post: post || [],
          cookies: jar,
          files: get().files,
        });
        const failed = !!result.fatal || result.errors.some((e) => e.severity === 'error');
        hops.push({
          method,
          path: parsed.raw,
          status: failed && result.status < 400 ? 500 : result.status,
          location: result.location,
          ms: result.ms,
          kind: result.kind === 'static' ? 'static' : failed ? 'error' : 'php',
        });
        txQueries.push(...result.queries);
        txErrors.push(...result.errors);
        applySetCookies(result.headers, jar);
        if (result.session !== null) session = result.session;
        if (result.location && hop < 5) {
          currentUrl = resolveUrl(result.location, currentUrl);
          method = 'GET';
          post = undefined;
          continue;
        }
        body = result.body;
        status = failed && result.status < 400 ? 500 : result.status;
        isHtml = (result.staticType || 'text/html').includes('html');
        break;
      }
      let history = get().history;
      let histIndex = get().histIndex;
      if (opts.push !== false) {
        history = [...history.slice(0, histIndex + 1), { url: startUrl, method: startMethod }];
        if (history.length > 60) history = history.slice(-60);
        histIndex = history.length - 1;
      } else if (typeof opts.keepIndex === 'number') {
        histIndex = opts.keepIndex;
      }
      const finalParsed = parseUrl(currentUrl);
      const doc = isHtml ? inlinePreviewAssets(body, get().files, finalParsed.path) : textDocument(body);
      const tx: Transaction = { id: txId, hops, time: Date.now(), queries: txQueries, errors: txErrors, session };
      set((prev) => ({
        url: finalParsed.raw,
        method: startMethod,
        doc,
        docNonce: prev.docNonce + 1,
        docStatus: status,
        history,
        histIndex,
        navBusy: false,
        transactions: [tx, ...prev.transactions].slice(0, 25),
        sqlLog: [...prev.sqlLog, ...txQueries].slice(-250),
        session: session ?? prev.session,
        cookies: jar,
        errors: txErrors,
      }));
      void saveCookies(jar);
      if (txErrors.length > 0 || status >= 500) set({ panelOpen: true, panelTab: 'errors' });
      void get().refreshDbInfo();
    } catch (err) {
      set({
        navBusy: false,
        errors: [{ file: '', line: 0, severity: 'error', message: err instanceof Error ? err.message : String(err) }],
      });
    }
  },

  reload: async () => {
    const s = get();
    if (!s.ready) return;
    await get().navigate(s.url, { method: 'GET', push: false });
  },

  back: async () => {
    const s = get();
    if (s.histIndex <= 0) return;
    const target = s.history[s.histIndex - 1];
    if (!target) return;
    await get().navigate(target.url, { method: target.method, push: false, keepIndex: s.histIndex - 1 });
  },

  forward: async () => {
    const s = get();
    if (s.histIndex >= s.history.length - 1) return;
    const target = s.history[s.histIndex + 1];
    if (!target) return;
    await get().navigate(target.url, { method: target.method, push: false, keepIndex: s.histIndex + 1 });
  },

  setUrl: (url) => set({ url }),

  refreshDbInfo: async () => {
    if (!studioRuntime.isReady) return;
    try {
      const dbInfo = await studioRuntime.inspect();
      set({ dbInfo });
    } catch {
      // inspector refresh is best-effort
    }
  },

  runSql: async (dbId, sql) => {
    const res = await studioRuntime.runSql(dbId, sql);
    void get().refreshDbInfo();
    return res;
  },

  resetDatabase: async () => {
    await resetVirtualDatabase();
    await get().refreshDbInfo();
    get().showToast('ok', toastText('dbResetDone'));
  },

  exportSchema: async () => {
    try {
      const dbs: SchemaDb[] = await studioRuntime.schema();
      downloadBlob(buildSchemaSql(dbs), 'schema.sql', 'text/sql');
      get().showToast('ok', toastText('exportSchemaDone'));
    } catch {
      get().showToast('error', toastText('exportZipFail'));
    }
  },

  exportZip: async () => {
    try {
      const s = get();
      const schema = buildSchemaSql(await studioRuntime.schema());
      const entries: { name: string; data: string | Uint8Array }[] = [];
      const order = s.fileOrder.length > 0 ? s.fileOrder : Object.keys(s.files);
      for (const path of order) {
        if (s.files[path] === undefined) continue;
        entries.push({ name: path.replace(/^\/+/, ''), data: s.files[path] });
      }
      entries.push({ name: 'schema.sql', data: schema });
      entries.push({
        name: 'README.txt',
        data:
          'PHP Flow Studio project export\n' +
          '================================\n\n' +
          '1. Copy the project files into your web root (htdocs / www).\n' +
          '2. Import the database schema and demo rows:\n' +
          '     mysql -u root -p < schema.sql\n' +
          '3. If your MySQL credentials differ, update the new mysqli(...) calls in db.php.\n',
      });
      downloadBlob(createZip(entries), 'php-flow-studio-project.zip', 'application/zip');
      get().showToast('ok', toastText('exportZipDone'));
    } catch {
      get().showToast('error', toastText('exportZipFail'));
    }
  },

  loadTemplate: async (id) => {
    const t = templateById(id);
    set((s) => ({
      files: { ...t.files },
      fileOrder: [...t.order],
      folders: [],
      openTabs: [t.active],
      activeTab: t.active,
      templateId: t.id,
      dirty: {},
      editorEpoch: s.editorEpoch + 1,
      history: [],
      histIndex: -1,
    }));
    get().persistNow();
    get().showToast('ok', toastText('tplLoaded'));
    await get().navigate('/index.php', { push: true });
  },

  setSidebarTab: (tab) => {
    set((s) => (s.sidebarOpen && s.sidebarTab === tab ? { sidebarOpen: false } : { sidebarTab: tab, sidebarOpen: true }));
  },
  setPanelOpen: (panelOpen) => set({ panelOpen }),
  setPanelTab: (panelTab) => set({ panelTab, panelOpen: true }),
  setMobilePreview: (mobilePreview) => set({ mobilePreview }),
  setPreviewWidth: (previewWidth) => set({ previewWidth: Math.max(300, Math.min(760, previewWidth)) }),
  setSidebarWidth: (sidebarWidth) => set({ sidebarWidth: Math.max(180, Math.min(360, sidebarWidth)) }),
  setPanelHeight: (panelHeight) => set({ panelHeight: Math.max(120, Math.min(360, panelHeight)) }),
  // Functional updates: pointermove fires faster than React renders, so a
  // closure over the rendered width would drop most of a fast drag.
  nudgePreviewWidth: (delta) => set((s) => ({ previewWidth: Math.max(300, Math.min(760, s.previewWidth + delta)) })),
  nudgeSidebarWidth: (delta) => set((s) => ({ sidebarWidth: Math.max(180, Math.min(360, s.sidebarWidth + delta)) })),
  nudgePanelHeight: (delta) => set((s) => ({ panelHeight: Math.max(120, Math.min(360, s.panelHeight + delta)) })),
  setCursor: (cursor) => set({ cursor }),
  showToast: (tone, text) => set({ toast: { tone, text, nonce: Date.now() } }),
  clearToast: (nonce) => {
    if (get().toast?.nonce === nonce) set({ toast: null });
  },
}));
