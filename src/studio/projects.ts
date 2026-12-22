import type { StudioTemplate } from './templates';

export interface ProjectRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  files: Record<string, string>;
  fileOrder: string[];
  folders: string[];
  openTabs: string[];
  activeTab: string;
  templateId: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  templateId: string;
}

export const DEFAULT_PROJECT_NAME = 'untitled-php-app';

/** Sensible default name per template; also used when migrating legacy v2 data. */
const TEMPLATE_NAMES: Record<string, string> = {
  guestbook: 'guestbook-app',
  login: 'login-app',
  dual: 'dual-db-app',
  blank: 'untitled-php-app',
};

export function templateProjectName(templateId: string): string {
  return TEMPLATE_NAMES[templateId] || 'my-php-app';
}

/** Trims, collapses whitespace and caps the length of a user-entered name. */
export function cleanProjectName(raw: string): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

/** Case-insensitive comparison key for duplicate checks. */
export function projectKey(name: string): string {
  return cleanProjectName(name).toLocaleLowerCase();
}

export function uniqueProjectName(base: string, existing: string[]): string {
  const root = cleanProjectName(base) || DEFAULT_PROJECT_NAME;
  const taken = new Set(existing.map(projectKey));
  if (!taken.has(projectKey(root))) return root;
  for (let i = 2; i < 1000; i++) {
    const candidate = root + '-' + i;
    if (!taken.has(projectKey(candidate))) return candidate;
  }
  return root + '-' + Date.now();
}

export function copyProjectName(sourceName: string, existing: string[]): string {
  const root = cleanProjectName(sourceName) || DEFAULT_PROJECT_NAME;
  return uniqueProjectName(root + '-copy', existing);
}

export function newProjectId(now = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return 'p_' + now.toString(36) + rand;
}

export function recordFromTemplate(template: StudioTemplate, id: string, name: string, now = Date.now()): ProjectRecord {
  return {
    id,
    name: cleanProjectName(name) || DEFAULT_PROJECT_NAME,
    createdAt: now,
    updatedAt: now,
    files: { ...template.files },
    fileOrder: [...template.order],
    folders: [],
    openTabs: [template.active],
    activeTab: template.active,
    templateId: template.id,
  };
}

export function cloneProjectRecord(source: ProjectRecord, id: string, name: string, now = Date.now()): ProjectRecord {
  return {
    id,
    name: cleanProjectName(name) || DEFAULT_PROJECT_NAME,
    createdAt: now,
    updatedAt: now,
    files: { ...source.files },
    fileOrder: [...source.fileOrder],
    folders: [...(source.folders || [])],
    openTabs: [...source.openTabs],
    activeTab: source.activeTab,
    templateId: source.templateId,
  };
}

export function summaryOf(record: ProjectRecord): ProjectSummary {
  return {
    id: record.id,
    name: record.name,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    templateId: record.templateId,
  };
}

export function sortSummaries(list: ProjectSummary[]): ProjectSummary[] {
  return [...list].sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.name.localeCompare(b.name));
}

/** Filesystem-safe download name for the .zip export of a project. */
export function safeZipFileName(name: string, fallback = 'php-flow-studio-project'): string {
  const base = cleanProjectName(name)
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (base || fallback) + '.zip';
}

export function projectNameFromZip(fileName: string): string {
  const base = String(fileName || '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.zip$/i, '')
    .trim();
  return cleanProjectName(base) || 'imported-project';
}

const IMPORT_EXTENSIONS = new Set(['.php', '.html', '.htm', '.css', '.js', '.mjs', '.json', '.txt', '.md', '.sql', '.svg', '.xml']);
export const MAX_IMPORT_FILES = 200;
export const MAX_IMPORT_FILE_BYTES = 512 * 1024;

export interface ImportedProjectFiles {
  files: Record<string, string>;
  order: string[];
  active: string;
}

/**
 * Turns raw .zip entries into project text files: text files only, safe paths,
 * size/count caps, and a single wrapping folder (my-app/index.php) is stripped
 * so the preview still finds /index.php.
 */
export function importedProjectFiles(entries: { name: string; data: Uint8Array }[]): ImportedProjectFiles | null {
  const decoder = new TextDecoder('utf-8');
  let files: Record<string, string> = {};
  let order: string[] = [];
  for (const entry of entries) {
    if (order.length >= MAX_IMPORT_FILES) break;
    if (!entry.data || entry.data.length > MAX_IMPORT_FILE_BYTES) continue;
    const path = normalizeImportPath(entry.name);
    if (!path) continue;
    const base = path.slice(path.lastIndexOf('/') + 1);
    const dot = base.lastIndexOf('.');
    const ext = dot > 0 ? base.slice(dot).toLowerCase() : '';
    if (!IMPORT_EXTENSIONS.has(ext)) continue;
    if (entry.data.includes(0)) continue;
    if (files[path] === undefined) order.push(path);
    files[path] = decoder.decode(entry.data);
  }
  if (order.length === 0) return null;
  if (!files['/index.php']) {
    const tops = new Set(order.map((p) => p.split('/')[1]));
    if (tops.size === 1) {
      const prefix = '/' + [...tops][0] + '/';
      if (order.every((p) => p.startsWith(prefix))) {
        const nextFiles: Record<string, string> = {};
        order = order.map((p) => {
          const np = '/' + p.slice(prefix.length);
          nextFiles[np] = files[p];
          return np;
        });
        files = nextFiles;
      }
    }
  }
  const sorted = [...order].sort((a, b) => (a === '/index.php' ? -1 : b === '/index.php' ? 1 : a.localeCompare(b)));
  return { files, order: sorted, active: files['/index.php'] !== undefined ? '/index.php' : sorted[0] };
}

/** Normalises a zip entry path into an absolute in-project path, rejecting traversal. */
export function normalizeImportPath(raw: string): string | null {
  let p = String(raw || '').replace(/\\/g, '/').trim();
  if (!p || p.endsWith('/')) return null;
  p = p.replace(/^\.\//, '').replace(/^\/+/, '');
  const parts = p.split('/').filter((seg) => seg && seg !== '.');
  if (parts.length === 0 || parts.some((seg) => seg === '..')) return null;
  const out = '/' + parts.join('/');
  return out.length > 200 ? null : out;
}
