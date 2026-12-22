import { describe, expect, it } from 'vitest';
import { compilePhpFile, hasPhpTags } from '../src/studio/runtime/compile';
import { applySetCookies, buildQueryString, normalizePath, parseUrl, resolveUrl } from '../src/studio/runtime/url';
import { inlinePreviewAssets, textDocument } from '../src/studio/runtime/html';
import { parsePhpErrors, cleanFatal } from '../src/studio/runtime/phpRuntime';
import { buildSchemaSql, crc32, createZip } from '../src/studio/export';
import { templates, templateById } from '../src/studio/templates';
import { STUDIO_STRINGS, st, stf } from '../src/studio/studioI18n';
import { normalizeLanguage } from '../src/i18n';

describe('studio compile & url helpers', () => {
  it('compiles PHP files into the StudioApp namespace', () => {
    const src = "<?php\necho 'hi';";
    const out = compilePhpFile(src);
    expect(out.startsWith('<?php namespace StudioApp;')).toBe(true);
    expect(out).toContain('use PDO;');
    expect(out.endsWith(src)).toBe(true);
    const strict = compilePhpFile("<?php declare(strict_types=1);\necho 1;");
    expect(strict.startsWith('<?php declare(strict_types=1); namespace StudioApp;')).toBe(true);
    const mixed = compilePhpFile('<h1><?= $title ?></h1>');
    expect(mixed.startsWith('<?php namespace StudioApp;')).toBe(true);
    expect(mixed).toContain('<h1><?= $title ?></h1>');
  });

  it('detects PHP tags', () => {
    expect(hasPhpTags('<?php echo 1;')).toBe(true);
    expect(hasPhpTags('<p>plain</p>')).toBe(false);
    expect(hasPhpTags('a <?= $x ?> b')).toBe(true);
  });

  it('parses and normalises virtual URLs', () => {
    expect(normalizePath('/a/b/../c.php')).toBe('/a/c.php');
    expect(normalizePath('index.php')).toBe('/index.php');
    const p = parseUrl('/index.php?edit=2&name=Ada%20L');
    expect(p.path).toBe('/index.php');
    expect(p.query).toEqual([['edit', '2'], ['name', 'Ada L']]);
    expect(p.raw).toBe('/index.php?edit=2&name=Ada%20L');
    expect(resolveUrl('login.php', '/index.php')).toBe('/login.php');
    expect(resolveUrl('?edit=3', '/index.php')).toBe('/index.php?edit=3');
    expect(resolveUrl('/dashboard.php', '/index.php?x=1')).toBe('/dashboard.php');
    expect(resolveUrl('https://example.com/x', '/index.php')).toBe('/x');
    expect(buildQueryString([['a', '1'], ['b', 'two words']])).toBe('?a=1&b=two%20words');
  });

  it('applies Set-Cookie headers including clearing', () => {
    const jar: Record<string, string> = {};
    applySetCookies(['Set-Cookie: PHPSESSID=abc123; Path=/; HttpOnly', 'Set-Cookie: theme=dark; Path=/'], jar);
    expect(jar).toEqual({ PHPSESSID: 'abc123', theme: 'dark' });
    applySetCookies(['Set-Cookie: PHPSESSID=; Path=/; Max-Age=0'], jar);
    expect(jar.PHPSESSID).toBeUndefined();
    expect(jar.theme).toBe('dark');
  });
});

describe('studio preview html', () => {
  const files = { '/style.css': 'body{color:red}', '/app.js': 'console.log(1)', '/index.php': '<h1>x</h1>' };
  it('inlines local CSS and JS and drops missing assets', () => {
    const html = '<html><head><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="missing.css"><link rel="icon" href="favicon.ico"></head><body><script src="app.js"></script><script src="nope.js"></script><h1>Hi</h1></body></html>';
    const out = inlinePreviewAssets(html, files, '/index.php');
    expect(out).toContain('<style data-source="/style.css">');
    expect(out).toContain('body{color:red}');
    expect(out).not.toContain('missing.css');
    expect(out).not.toContain('favicon.ico');
    expect(out).toContain('<script data-source="/app.js">');
    expect(out).not.toContain('nope.js');
    expect(out).toContain('Content-Security-Policy');
  });

  it('wraps non-html output as escaped text', () => {
    const out = textDocument('<b>1 < 2</b>');
    expect(out).toContain('&lt;b&gt;1 &lt; 2&lt;/b&gt;');
    expect(out).not.toContain('<b>1');
  });
});

describe('PHP diagnostics parsing', () => {
  it('parses fatal, parse and warning lines', () => {
    const stderr = [
      'PHP Fatal error:  Uncaught Error: Call to undefined function StudioApp\\missing() in /app/index.php:7',
      'Stack trace:',
      '#0 {main}',
      'PHP Parse error:  syntax error, unexpected token ";" in /app/broken.php on line 3',
      'PHP Warning:  Undefined array key "nope" in /app/index.php on line 9',
    ].join('\n');
    const errs = parsePhpErrors(stderr);
    expect(errs.length).toBe(3);
    expect(errs[0]).toMatchObject({ file: '/index.php', line: 7, severity: 'error' });
    expect(errs[1]).toMatchObject({ file: '/broken.php', line: 3, severity: 'error' });
    expect(errs[2]).toMatchObject({ file: '/index.php', line: 9, severity: 'warning' });
    expect(cleanFatal('Uncaught Error: Call to undefined function foo() in /app/index.php:5')).toBe('Error: Call to undefined function foo()');
  });
});

describe('zip writer & schema export', () => {
  it('computes standard crc32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('writes a readable STORE zip with local headers, central directory and EOCD', () => {
    const zip = createZip([{ name: 'index.php', data: '<?php echo 1;' }, { name: 'schema.sql', data: 'SELECT 1;' }]);
    const dv = new DataView(zip.buffer);
    expect(dv.getUint32(0, true)).toBe(0x04034b50);
    const eocd = zip.length - 22;
    expect(dv.getUint32(eocd, true)).toBe(0x06054b50);
    expect(dv.getUint16(eocd + 10, true)).toBe(2);
    const text = new TextDecoder('latin1').decode(zip);
    expect(text).toContain('index.php');
    expect(text).toContain('schema.sql');
    expect(text).toContain('<?php echo 1;');
    expect(dv.getUint32(eocd + 16, true)).toBeGreaterThan(0);
  });

  it('generates MySQL-compatible schema SQL with data', () => {
    const sql = buildSchemaSql([
      {
        id: 'localhost__demo_app.sqlite',
        host: 'localhost',
        db: 'demo_app',
        tables: [
          {
            name: 'users',
            sql: 'CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(100), note TEXT)',
            rows: [{ id: '1', name: "O'Brien", note: null }],
          },
        ],
      },
    ]);
    expect(sql).toContain('CREATE DATABASE IF NOT EXISTS `demo_app`');
    expect(sql).toContain('USE `demo_app`;');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS `users`');
    expect(sql).toContain('INT AUTO_INCREMENT PRIMARY KEY');
    expect(sql).toContain("INSERT INTO `users` (`id`, `name`, `note`) VALUES ('1', 'O''Brien', NULL);");
    expect(sql).toContain('ENGINE=InnoDB');
    expect(buildSchemaSql([])).toContain('No virtual databases yet');
  });
});

describe('studio templates & copy', () => {
  it('ships four complete starter projects', () => {
    expect(templates.map((t) => t.id)).toEqual(['guestbook', 'login', 'dual', 'blank']);
    for (const t of templates) {
      expect(Object.keys(t.files).length, t.id).toBeGreaterThan(0);
      for (const p of t.order) expect(t.files[p], t.id + ' ' + p).toBeTypeOf('string');
      expect(t.files[t.active], t.id + ' active').toBeTypeOf('string');
      expect(t.order).toContain('/index.php');
      expect(t.name.en.length + t.name.zhHans.length + t.name.zhHant.length).toBeGreaterThan(6);
    }
    expect(templateById('login').order).toEqual(['/index.php', '/login.php', '/dashboard.php', '/logout.php', '/db.php', '/style.css']);
    const all = templates.map((t) => Object.values(t.files).join('\n')).join('\n');
    expect(all).toContain("new mysqli('localhost'");
    expect(all).toContain("new mysqli('129.23.12.23'");
    expect(all).toContain('password_verify');
    expect(/\bDSE\b|Exam Focus|考試|考试/.test(all)).toBe(false);
  });

  it('provides Studio copy in all three languages without exam labels', () => {
    const keys = Object.keys(STUDIO_STRINGS);
    expect(keys.length).toBeGreaterThan(80);
    for (const k of keys) {
      const bi = (STUDIO_STRINGS as Record<string, { en: string; zhHans: string; zhHant: string }>)[k];
      expect(bi.en.trim().length, k).toBeGreaterThan(0);
      expect(bi.zhHans.trim().length, k).toBeGreaterThan(0);
      expect(bi.zhHant.trim().length, k).toBeGreaterThan(0);
    }
    const text = keys.map((k) => JSON.stringify((STUDIO_STRINGS as Record<string, unknown>)[k])).join(' ');
    expect(/\bDSE\b|Exam Focus|\bexam\b|考試|考试/i.test(text)).toBe(false);
    expect(st('zh-Hant', 'abExplorer')).toBe('檔案總管');
    expect(st('zh-Hans', 'abExplorer')).toBe('资源管理器');
    expect(stf('zh-Hant', 'sbLnCol', { l: 3, c: 8 })).toContain('3');
    expect(normalizeLanguage('zh-TW')).toBe('zh-Hant');
  });
});
