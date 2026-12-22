import type { SchemaDb } from './runtime/phpRuntime';

/** Dependency-free STORE-method zip writer (UTF-8 names, crc32, local + central headers). */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  name: string;
  data: Uint8Array | string;
}

export interface ZipFile {
  name: string;
  data: Uint8Array;
}

export function createZip(entries: ZipEntry[]): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
  const dosDate = (((now.getFullYear() - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0xf) << 5) | (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = typeof entry.data === 'string' ? enc.encode(entry.data) : entry.data;
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    chunks.push(local, data);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    central.push(cd);
    offset += local.length + data.length;
  }

  const centralSize = central.reduce((a, c) => a + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + centralSize + 22);
  let p = 0;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  for (const c of central) {
    out.set(c, p);
    p += c.length;
  }
  out.set(eocd, p);
  return out;
}

async function inflateRaw(raw: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot decompress .zip files');
  const stream = new Response(raw as unknown as BodyInit).body;
  if (!stream) throw new Error('Could not read the compressed entry');
  const inflated = stream.pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(inflated).arrayBuffer());
}

/** Reads a .zip archive (STORE or DEFLATE entries) into raw file bytes. */
export async function readZip(bytes: Uint8Array): Promise<ZipFile[]> {
  if (bytes.length < 22) throw new Error('Not a zip archive');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  const lowest = Math.max(0, bytes.length - 22 - 65535);
  for (let i = bytes.length - 22; i >= lowest; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Not a zip archive');
  const total = dv.getUint16(eocd + 10, true);
  let offset = dv.getUint32(eocd + 16, true);
  const decoder = new TextDecoder('utf-8');
  const out: ZipFile[] = [];
  for (let i = 0; i < total; i++) {
    if (offset + 46 > bytes.length || dv.getUint32(offset, true) !== 0x02014b50) throw new Error('Damaged zip central directory');
    const method = dv.getUint16(offset + 10, true);
    const compSize = dv.getUint32(offset + 20, true);
    const nameLen = dv.getUint16(offset + 28, true);
    const extraLen = dv.getUint16(offset + 30, true);
    const commentLen = dv.getUint16(offset + 32, true);
    const localOffset = dv.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
    offset += 46 + nameLen + extraLen + commentLen;
    if (!name || name.endsWith('/')) continue;
    if (localOffset + 30 > bytes.length || dv.getUint32(localOffset, true) !== 0x04034b50) throw new Error('Damaged zip entry: ' + name);
    const lNameLen = dv.getUint16(localOffset + 26, true);
    const lExtraLen = dv.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    if (start + compSize > bytes.length) throw new Error('Truncated zip entry: ' + name);
    const raw = bytes.subarray(start, start + compSize);
    if (method === 0) out.push({ name, data: raw.slice() });
    else if (method === 8) out.push({ name, data: await inflateRaw(raw) });
    else throw new Error('Unsupported zip compression method ' + method);
  }
  return out;
}

function sqliteDdlToMysql(sql: string): string {
  let s = sql.trim().replace(/\s+/g, ' ');
  if (!/^create\s+table/i.test(s)) return s.endsWith(';') ? s : s + ';';
  s = s.replace(/^create\s+table\s+(?:if\s+not\s+exists\s+)?["\x60]?([A-Za-z0-9_]+)["\x60]?/i, (_m, n: string) => 'CREATE TABLE IF NOT EXISTS \x60' + n + '\x60');
  s = s.replace(/INTEGER\s+PRIMARY\s+KEY\s+AUTOINCREMENT/gi, 'INT AUTO_INCREMENT PRIMARY KEY');
  s = s.replace(/\bINTEGER\b/gi, 'INT');
  s = s.replace(/\bREAL\b/gi, 'DOUBLE');
  if (!/ENGINE\s*=/i.test(s)) s = s.replace(/\)\s*;?$/, ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
  s = s.replace(/;\s*$/, '');
  return s + ';';
}

function sqlLiteral(v: string | null | undefined): string {
  if (v === null || v === undefined) return 'NULL';
  return "'" + String(v).replace(/'/g, "''") + "'";
}

/** MySQL-compatible schema dump: DDL + INSERTs for every virtual database. */
export function buildSchemaSql(dbs: SchemaDb[]): string {
  const lines: string[] = [];
  lines.push('-- PHP Flow Studio · MySQL-compatible schema export');
  lines.push('-- Generated ' + new Date().toISOString());
  lines.push('-- Import with: mysql -u root -p < schema.sql');
  lines.push('');
  if (dbs.length === 0) {
    lines.push('-- No virtual databases yet. Connect with new mysqli(...) and create a table first.');
    return lines.join('\n') + '\n';
  }
  const seenDbs = new Set<string>();
  dbs.forEach((db, i) => {
    lines.push('-- ============================================================');
    lines.push('-- Connection ' + (i + 1) + ': ' + db.host + ' -> ' + db.db);
    lines.push('-- ============================================================');
    if (!seenDbs.has(db.db)) {
      seenDbs.add(db.db);
      lines.push('CREATE DATABASE IF NOT EXISTS \x60' + db.db + '\x60 CHARACTER SET utf8mb4;');
    }
    lines.push('USE \x60' + db.db + '\x60;');
    lines.push('');
    for (const t of db.tables) {
      lines.push(sqliteDdlToMysql(t.sql));
      for (const row of t.rows) {
        const cols = Object.keys(row);
        lines.push(
          'INSERT INTO \x60' + t.name + '\x60 (' + cols.map((c) => '\x60' + c + '\x60').join(', ') + ') VALUES (' + cols.map((c) => sqlLiteral(row[c])).join(', ') + ');',
        );
      }
      lines.push('');
    }
  });
  return lines.join('\n') + '\n';
}

export function downloadBlob(data: Uint8Array | string, filename: string, type: string): void {
  const blob = new Blob([typeof data === 'string' ? data : (data as unknown as BlobPart)], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
