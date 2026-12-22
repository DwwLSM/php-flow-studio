import { describe, expect, it } from 'vitest';
import {
  cleanProjectName,
  cloneProjectRecord,
  copyProjectName,
  DEFAULT_PROJECT_NAME,
  importedProjectFiles,
  newProjectId,
  normalizeImportPath,
  projectKey,
  projectNameFromZip,
  recordFromTemplate,
  safeZipFileName,
  sortSummaries,
  summaryOf,
  templateProjectName,
  uniqueProjectName,
} from '../src/studio/projects';
import { templateById } from '../src/studio/templates';
import { crc32, createZip, readZip } from '../src/studio/export';
import { errorMessage, isStaleChunkMessage, staleReloadDecision, STALE_RELOAD_FLAG } from '../src/bootGuard';

describe('project workspace helpers', () => {
  it('derives sensible default names, including for legacy templates', () => {
    expect(templateProjectName('blank')).toBe(DEFAULT_PROJECT_NAME);
    expect(templateProjectName('guestbook')).toBe('guestbook-app');
    expect(templateProjectName('login')).toBe('login-app');
    expect(templateProjectName('dual')).toBe('dual-db-app');
    expect(templateProjectName('unknown')).toBe('my-php-app');
  });

  it('cleans and de-duplicates names case-insensitively', () => {
    expect(cleanProjectName('  my   app\n ')).toBe('my app');
    expect(cleanProjectName('x'.repeat(80)).length).toBe(60);
    expect(projectKey('My-App')).toBe(projectKey('my-app'));
    expect(uniqueProjectName('untitled-php-app', [])).toBe('untitled-php-app');
    expect(uniqueProjectName('untitled-php-app', ['untitled-php-app'])).toBe('untitled-php-app-2');
    expect(uniqueProjectName('My-App', ['my-app', 'MY-APP-2'])).toBe('My-App-3');
    expect(uniqueProjectName('   ', [])).toBe('untitled-php-app');
    expect(copyProjectName('guestbook-app', ['guestbook-app'])).toBe('guestbook-app-copy');
    expect(copyProjectName('guestbook-app', ['guestbook-app', 'guestbook-app-copy'])).toBe('guestbook-app-copy-2');
  });

  it('builds fresh records per template and clones them independently', () => {
    const t = templateById('guestbook');
    const rec = recordFromTemplate(t, 'p_1', '  My App  ', 1000);
    expect(rec).toMatchObject({ id: 'p_1', name: 'My App', createdAt: 1000, updatedAt: 1000, templateId: 'guestbook' });
    expect(rec.files).not.toBe(t.files);
    expect(rec.files).toEqual(t.files);
    rec.files['/index.php'] = 'changed';
    expect(t.files['/index.php']).not.toBe('changed');
    expect(rec.fileOrder).toEqual(t.order);
    expect(rec.openTabs).toEqual([t.active]);
    expect(rec.activeTab).toBe(t.active);
    expect(rec.folders).toEqual([]);

    const copy = cloneProjectRecord(rec, 'p_2', 'My App-copy', 2000);
    expect(copy.id).toBe('p_2');
    expect(copy.name).toBe('My App-copy');
    copy.files['/extra.php'] = '<?php';
    expect(rec.files['/extra.php']).toBeUndefined();

    expect(summaryOf(rec)).toEqual({ id: 'p_1', name: 'My App', createdAt: 1000, updatedAt: 1000, templateId: 'guestbook' });
    const sorted = sortSummaries([
      { id: 'a', name: 'a', createdAt: 1, updatedAt: 5, templateId: 'blank' },
      { id: 'b', name: 'b', createdAt: 1, updatedAt: 9, templateId: 'blank' },
    ]);
    expect(sorted.map((s) => s.id)).toEqual(['b', 'a']);
  });

  it('generates unique project ids and safe export file names', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 200; i++) ids.add(newProjectId(1700000000000 + i));
    expect(ids.size).toBe(200);
    expect(safeZipFileName('my app!')).toBe('my-app.zip');
    expect(safeZipFileName('  ')).toBe('php-flow-studio-project.zip');
    expect(projectNameFromZip('C:\\tmp\\My App.zip')).toBe('My App');
    expect(projectNameFromZip('project.zip')).toBe('project');
  });
});

describe('zip import helpers', () => {
  const enc = new TextEncoder();

  it('normalises paths and rejects traversal or junk', () => {
    expect(normalizeImportPath('index.php')).toBe('/index.php');
    expect(normalizeImportPath('./css/style.css')).toBe('/css/style.css');
    expect(normalizeImportPath('a//b/../c.php')).toBeNull();
    expect(normalizeImportPath('../secret.txt')).toBeNull();
    expect(normalizeImportPath('/etc/passwd')).toBe('/etc/passwd');
    expect(normalizeImportPath('folder/')).toBeNull();
    expect(normalizeImportPath('   ')).toBeNull();
  });

  it('keeps text source files only and puts index.php first', () => {
    const files = importedProjectFiles([
      { name: 'style.css', data: enc.encode('body{}') },
      { name: 'index.php', data: enc.encode('<?php echo 1;') },
      { name: 'logo.png', data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 1]) },
      { name: 'notes.txt', data: enc.encode('hello') },
      { name: '../outside.php', data: enc.encode('<?php') },
      { name: 'binary.php', data: new Uint8Array([0x3c, 0x00, 0x3f]) },
    ]);
    expect(files).not.toBeNull();
    expect(files!.order).toEqual(['/index.php', '/notes.txt', '/style.css']);
    expect(files!.active).toBe('/index.php');
    expect(files!.files['/notes.txt']).toBe('hello');
    expect(files!.files['/logo.png']).toBeUndefined();
    expect(files!.files['/binary.php']).toBeUndefined();
    expect(files!.files['/outside.php']).toBeUndefined();
  });

  it('strips a single wrapping folder when it hides index.php', () => {
    const files = importedProjectFiles([
      { name: 'my-app/index.php', data: enc.encode('<?php echo "hi";') },
      { name: 'my-app/style.css', data: enc.encode('body{}') },
      { name: 'my-app/pages/about.php', data: enc.encode('<?php') },
    ]);
    expect(files!.order).toEqual(['/index.php', '/pages/about.php', '/style.css']);
    expect(files!.files['/index.php']).toContain('hi');
    expect(files!.files['/pages/about.php']).toBe('<?php');
    expect(importedProjectFiles([{ name: 'readme.md.bin', data: new Uint8Array([1, 2, 3]) }])).toBeNull();
    expect(importedProjectFiles([])).toBeNull();
  });

  it('reads back STORE zips written by createZip', async () => {
    const zip = createZip([
      { name: 'index.php', data: '<?php echo "hi";' },
      { name: 'style.css', data: 'body{color:red}' },
    ]);
    const entries = await readZip(zip);
    expect(entries.map((e) => e.name)).toEqual(['index.php', 'style.css']);
    expect(new TextDecoder().decode(entries[0].data)).toBe('<?php echo "hi";');
    expect(new TextDecoder().decode(entries[1].data)).toBe('body{color:red}');
  });

  it('reads DEFLATE zips (method 8) via DecompressionStream', async () => {
    const data = enc.encode('<?php echo "deflated";');
    const compressed = new Uint8Array(
      await new Response(
        new Response(data as unknown as BodyInit).body!.pipeThrough(new CompressionStream('deflate-raw' as CompressionFormat)),
      ).arrayBuffer(),
    );
    const name = enc.encode('deflate.php');
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 8, true);
    lv.setUint32(14, crc32(data), true);
    lv.setUint32(18, compressed.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(16, crc32(data), true);
    cv.setUint32(20, compressed.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, 0, true);
    central.set(name, 46);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, 1, true);
    ev.setUint16(10, 1, true);
    ev.setUint32(12, central.length, true);
    ev.setUint32(16, local.length + compressed.length, true);
    const zip = new Uint8Array(local.length + compressed.length + central.length + eocd.length);
    let p = 0;
    for (const part of [local, compressed, central, eocd]) {
      zip.set(part, p);
      p += part.length;
    }
    const entries = await readZip(zip);
    expect(entries).toHaveLength(1);
    expect(entries[0].name).toBe('deflate.php');
    expect(new TextDecoder().decode(entries[0].data)).toBe('<?php echo "deflated";');
  });

  it('rejects non-zip data', async () => {
    await expect(readZip(enc.encode('not a zip at all'))).rejects.toThrow();
  });

  it('ships a minimal blank starter with index.php + style.css', () => {
    const blank = templateById('blank');
    expect(blank.order).toEqual(['/index.php', '/style.css']);
    expect(blank.files['/index.php']).toContain('Hello from PHP');
    expect(blank.files['/index.php']).not.toContain("require 'db.php'");
    expect(blank.files['/style.css']).toContain('body');
    expect(blank.files['/index.php'].length).toBeLessThan(700);
  });
});

describe('stale-chunk boot guard', () => {
  it('recognises Vite / dynamic-import / stale asset failures', () => {
    expect(isStaleChunkMessage('TypeError: Failed to fetch dynamically imported module: https://x/assets/App-abc.js')).toBe(true);
    expect(isStaleChunkMessage('Importing a module script failed.')).toBe(true);
    expect(isStaleChunkMessage('error loading dynamically imported module')).toBe(true);
    expect(isStaleChunkMessage('Loading chunk 42 failed.')).toBe(true);
    expect(isStaleChunkMessage('Unable to preload CSS for /assets/App-x.css')).toBe(true);
    expect(isStaleChunkMessage('vite:preloadError')).toBe(true);
    expect(isStaleChunkMessage('Error: Engine download failed (404)')).toBe(true);
    expect(isStaleChunkMessage('Failed to fetch')).toBe(true);
    expect(isStaleChunkMessage('Load failed')).toBe(true);
  });

  it('does not misclassify real engine or code errors', () => {
    expect(isStaleChunkMessage('Error: The engine module could not be compiled: CompileError')).toBe(false);
    expect(isStaleChunkMessage('TypeError: undefined is not a function')).toBe(false);
    expect(isStaleChunkMessage('Engine download failed (500)')).toBe(false);
    expect(isStaleChunkMessage('')).toBe(false);
  });

  it('decides to reload once per session and then give up', () => {
    expect(staleReloadDecision('Failed to fetch dynamically imported module', false)).toBe('reload');
    expect(staleReloadDecision('Failed to fetch dynamically imported module', true)).toBe('give-up');
    expect(staleReloadDecision('CompileError', false)).toBe('ignore');
    expect(staleReloadDecision('CompileError', true)).toBe('ignore');
    expect(STALE_RELOAD_FLAG).toBe('php-flow-studio:stale-chunk-reload');
  });

  it('normalises thrown values and event payloads into messages', () => {
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe('TypeError: Failed to fetch');
    expect(errorMessage('plain')).toBe('plain');
    expect(errorMessage({ payload: new Error('vite:preloadError') })).toContain('vite:preloadError');
    expect(errorMessage(null)).toBe('');
  });
});
