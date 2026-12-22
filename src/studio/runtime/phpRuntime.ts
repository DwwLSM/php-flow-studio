import { PHP, loadPHPRuntime } from '@php-wasm/universal';
import { getPHPLoaderModule, jspi } from '@php-wasm/web-8-3';
import { compilePhpFile, hasPhpTags } from './compile';
import { onVirtualDbReset, saveProjectDb } from './persistence';
import shimSource from './php/shim.php?raw';
import runnerSource from './php/runner.php?raw';
import adminSource from './php/admin.php?raw';

export interface PhpError {
  file: string;
  line: number;
  severity: string;
  message: string;
}

export interface SqlLogEntry {
  db: string;
  sql: string;
  params: string[];
  rows: number;
  action: string;
  error: string | null;
}

export interface RequestResult {
  kind: 'php' | 'static';
  status: number;
  headers: string[];
  location: string | null;
  body: string;
  queries: SqlLogEntry[];
  session: Record<string, string> | null;
  sessionId: string | null;
  errors: PhpError[];
  fatal: string | null;
  staticType: string;
  ms: number;
}

export interface DbColumnInfo {
  name: string;
  type: string;
  pk: boolean;
}
export interface DbTableInfo {
  name: string;
  columns: DbColumnInfo[];
  rows: Record<string, string | null>[];
  count: number;
}
export interface DbInfo {
  id: string;
  host: string;
  db: string;
  tables: DbTableInfo[];
}
export interface SchemaTable {
  name: string;
  sql: string;
  rows: Record<string, string | null>[];
}
export interface SchemaDb {
  id: string;
  host: string;
  db: string;
  tables: SchemaTable[];
}
export interface AdminQueryResult {
  ok: boolean;
  kind?: 'rows' | 'write';
  columns?: string[];
  rows?: Record<string, string | null>[];
  affected?: number;
  error?: string;
  ms?: number;
}

const TEXT_TYPES: Record<string, string> = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.txt': 'text/plain',
  '.md': 'text/plain',
};

function extOf(path: string): string {
  const base = path.slice(path.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot).toLowerCase() : '';
}

function hashText(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36) + ':' + s.length;
}

/** Parses PHP CLI/WASM diagnostics into editor-friendly file/line errors. */
export function parsePhpErrors(stderr: string): PhpError[] {
  const out: PhpError[] = [];
  const seen = new Set<string>();
  const re = /^PHP\s+(Fatal error|Parse error|Warning|Notice|Deprecated|Catchable fatal error):\s+(.*?)(?:\s+in\s+(\/[^\s:]+?))(?::(\d+)|(?:\s+on line\s+(\d+)))/;
  for (const raw of stderr.split(/\r?\n/)) {
    const m = re.exec(raw.trim());
    if (!m) continue;
    const file = (m[3] || '').replace(/^\/app/, '');
    const line = parseInt(m[4] || m[5] || '0', 10);
    const severity = /error/i.test(m[1]) ? 'error' : m[1].toLowerCase();
    const message = m[2].trim();
    const key = file + ':' + line + ':' + message;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ file, line, severity, message });
  }
  return out;
}

/** Extracts a human-readable message from a PHP fatal error string. */
export function cleanFatal(message: string | null): string | null {
  if (!message) return null;
  const m = /^(?:Uncaught\s+)?(?:Error|Exception|ParseError|TypeError|ValueError|ArgumentCountError)?:?\s*([^\n]*?)(?:\s+in\s+\/app\/.*)?$/.exec(message.trim());
  if (/^Uncaught\s+(\w+):\s*(.*?)\s+in\s+\/app\//.test(message)) {
    return message.replace(/^Uncaught\s+/, '').replace(/\s+in\s+\/app\/.*$/, '');
  }
  return (m && m[1]) || message.slice(0, 200);
}

class StudioRuntime {
  private php: PHP | null = null;
  private loading: Promise<void> | null = null;
  private tracks = new Set<string>();
  private syncSignature = '';
  private projectId: string | null = null;
  mode: 'jspi' | 'asyncify' | null = null;

  get isReady(): boolean {
    return this.php !== null;
  }

  async ensureLoaded(): Promise<void> {
    if (this.php) return;
    if (this.loading) return this.loading;
    this.loading = (async () => {
      const mode = (await jspi()) ? 'jspi' : 'asyncify';
      this.mode = mode;
      const loader = await getPHPLoaderModule();
      const runtimeId = await loadPHPRuntime(loader as never, { phpWasmAsyncMode: mode } as never);
      const php = new PHP(runtimeId);
      php.mkdirTree('/internal');
      php.mkdirTree('/app');
      php.mkdirTree('/persist/dbs');
      php.writeFile('/internal/shim.php', shimSource);
      php.writeFile('/internal/runner.php', runnerSource);
      php.writeFile('/internal/admin.php', adminSource);
      this.php = php;
      onVirtualDbReset(() => this.resetLiveDb());
    })();
    try {
      await this.loading;
    } finally {
      this.loading = null;
    }
  }

  /**
   * Switches the runtime to a project: clears the live virtual databases and
   * restores that project's own snapshot. Every later persistDb() writes into
   * this project's slot only.
   */
  async activateProject(projectId: string, snapshot: Record<string, Uint8Array | string>): Promise<void> {
    await this.ensureLoaded();
    const php = this.php as PHP;
    this.projectId = projectId;
    this.resetLiveDb();
    for (const [path, value] of Object.entries(snapshot)) {
      if (!path.startsWith('/persist/')) continue;
      const dir = path.slice(0, path.lastIndexOf('/'));
      if (dir && dir !== '/persist') php.mkdirTree(dir);
      try {
        php.writeFile(path, value);
      } catch {
        // skip unreadable snapshot entries
      }
    }
  }

  private syncProject(files: Record<string, string>): void {
    const php = this.php;
    if (!php) return;
    const entries = Object.entries(files);
    const sig = entries.map(([k, v]) => k + ':' + hashText(v)).join('|');
    if (sig === this.syncSignature) return;
    this.syncSignature = sig;
    const next = new Set<string>();
    for (const [path, content] of entries) {
      if (!path.startsWith('/')) continue;
      const target = '/app' + path;
      const dir = target.slice(0, target.lastIndexOf('/'));
      if (dir && dir !== '/app') php.mkdirTree(dir);
      const compiled = extOf(path) === '.php' || hasPhpTags(content) ? compilePhpFile(content) : content;
      php.writeFile(target, compiled);
      next.add(path);
    }
    for (const old of Array.from(this.tracks)) {
      if (!next.has(old)) {
        try {
          php.unlink('/app' + old);
        } catch {
          // already gone
        }
      }
    }
    this.tracks = next;
  }

  private async persistDb(projectId: string | null = this.projectId): Promise<void> {
    const php = this.php;
    if (!php || !projectId) return;
    const entries: Record<string, Uint8Array | string> = {};
    try {
      const listed = php.listFiles('/persist/dbs');
      for (const item of listed) {
        const base = item.split('/').pop() || '';
        if (!base || base === '.' || base === '..') continue;
        const full = item.startsWith('/') ? item : '/persist/dbs/' + item;
        try {
          if (php.isFile(full)) entries[full] = php.readFileAsBuffer(full);
        } catch {
          // directory entries are skipped
        }
      }
      if (php.fileExists('/persist/sessions.json')) {
        entries['/persist/sessions.json'] = php.readFileAsText('/persist/sessions.json');
      }
    } catch {
      // nothing to persist yet
    }
    await saveProjectDb(projectId, entries);
  }

  private resetLiveDb(): void {
    const php = this.php;
    if (!php) return;
    try {
      for (const item of php.listFiles('/persist/dbs')) {
        const base = item.split('/').pop() || '';
        if (!base || base === '.' || base === '..') continue;
        const full = item.startsWith('/') ? item : '/persist/dbs/' + item;
        try {
          if (php.isFile(full)) php.unlink(full);
        } catch {
          // ignore
        }
      }
      if (php.fileExists('/persist/sessions.json')) php.unlink('/persist/sessions.json');
    } catch {
      // ignore
    }
  }

  /** Runs one virtual HTTP request through PHP (or serves a static file). */
  async request(opts: {
    method: string;
    path: string;
    get: [string, string][];
    post: [string, string][];
    cookies: Record<string, string>;
    files: Record<string, string>;
  }): Promise<RequestResult> {
    await this.ensureLoaded();
    const php = this.php as PHP;
    const path = opts.path;
    const content = Object.prototype.hasOwnProperty.call(opts.files, path) ? opts.files[path] : undefined;
    if (content === undefined) {
      const directoryIndex = opts.files[path.replace(/\/$/, '') + '/index.php'];
      if (directoryIndex !== undefined) {
        return this.request({ ...opts, path: path.replace(/\/$/, '') + '/index.php' });
      }
      return {
        kind: 'static',
        status: 404,
        headers: [],
        location: null,
        body: '<!doctype html><meta charset="utf-8"><title>404 Not Found</title><body style="font-family:system-ui;background:#0b1020;color:#e2e8f0;padding:40px"><h1>404 Not Found</h1><p>' + path + ' was not found in this project.</p>',
        queries: [],
        session: null,
        sessionId: null,
        errors: [],
        fatal: null,
        staticType: 'text/html',
        ms: 0,
      };
    }
    const ext = extOf(path);
    if (ext !== '.php' && !hasPhpTags(content)) {
      return {
        kind: 'static',
        status: 200,
        headers: [],
        location: null,
        body: content,
        queries: [],
        session: null,
        sessionId: null,
        errors: [],
        fatal: null,
        staticType: TEXT_TYPES[ext] || 'text/plain',
        ms: 0,
      };
    }
    const projectAtStart = this.projectId;
    this.syncProject(opts.files);
    php.writeFile(
      '/internal/req.json',
      JSON.stringify({ method: opts.method.toUpperCase(), path, get: opts.get, post: opts.post, cookies: opts.cookies }),
    );
    try {
      if (php.fileExists('/internal/result.json')) php.unlink('/internal/result.json');
    } catch {
      // ignore
    }
    const t0 = performance.now();
    const res = await php.runStream({ scriptPath: '/internal/runner.php' });
    const stdout = await res.stdoutText;
    const stderr = await res.stderrText;
    const ms = performance.now() - t0;
    let meta: { status?: number; headers?: string[]; queries?: SqlLogEntry[]; session?: Record<string, string> | null; sessionId?: string | null; fatal?: string | null } = {};
    try {
      if (php.fileExists('/internal/result.json')) {
        meta = JSON.parse(php.readFileAsText('/internal/result.json')) as typeof meta;
      }
    } catch {
      meta = {};
    }
    const headers = Array.isArray(meta.headers) ? meta.headers : [];
    const locationHeader = headers.find((h) => /^location:/i.test(h));
    const location = locationHeader ? locationHeader.slice(locationHeader.indexOf(':') + 1).trim() : null;
    const errors = parsePhpErrors(stderr);
    if (meta.fatal && errors.length === 0) {
      const m = /^(.*?)\s+in\s+(\/app\/[^\s]+?)\s+on line (\d+)/.exec(meta.fatal);
      errors.push({
        file: m ? m[2].replace(/^\/app/, '') : '',
        line: m ? parseInt(m[3], 10) : 0,
        severity: 'error',
        message: cleanFatal(meta.fatal) || meta.fatal,
      });
    }
    await this.persistDb(projectAtStart);
    return {
      kind: 'php',
      status: meta.status || 200,
      headers,
      location,
      body: stdout,
      queries: Array.isArray(meta.queries) ? meta.queries : [],
      session: meta.session ?? null,
      sessionId: meta.sessionId ?? null,
      errors,
      fatal: meta.fatal ?? null,
      staticType: 'text/html',
      ms,
    };
  }

  async admin<T = Record<string, unknown>>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
    await this.ensureLoaded();
    const php = this.php as PHP;
    php.writeFile('/internal/admin.json', JSON.stringify({ action, ...payload }));
    const res = await php.runStream({ scriptPath: '/internal/admin.php' });
    const out = (await res.stdoutText).trim();
    try {
      return JSON.parse(out) as T;
    } catch {
      return { ok: false, error: 'Invalid admin response: ' + out.slice(0, 160) } as unknown as T;
    }
  }

  async inspect(): Promise<DbInfo[]> {
    const res = await this.admin<{ ok: boolean; databases?: DbInfo[] }>('inspect');
    return res.ok && Array.isArray(res.databases) ? res.databases : [];
  }

  async runSql(dbId: string, sql: string): Promise<AdminQueryResult> {
    const projectAtStart = this.projectId;
    const res = await this.admin<AdminQueryResult>('query', { db: dbId, sql });
    if (res && res.ok) await this.persistDb(projectAtStart);
    return res;
  }

  async schema(): Promise<SchemaDb[]> {
    const res = await this.admin<{ ok: boolean; databases?: SchemaDb[] }>('schema');
    return res.ok && Array.isArray(res.databases) ? res.databases : [];
  }
}

export const studioRuntime = new StudioRuntime();

// Small debugging handle (used by smoke tests and manual inspection).
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__pfsStudio = studioRuntime;
}
