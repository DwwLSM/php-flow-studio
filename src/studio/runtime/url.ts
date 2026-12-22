/** URL helpers for the virtual browser (no real network, everything relative). */

export interface ParsedUrl {
  /** Pathname without query string, always starting with "/". */
  path: string;
  raw: string;
  query: [string, string][];
}

export function normalizePath(raw: string): string {
  let p = raw.split('#')[0].split('?')[0];
  if (!p.startsWith('/')) p = '/' + p;
  const parts = p.split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  let res = '/' + out.join('/');
  res = res.replace(/\/{2,}/g, '/');
  return res;
}

export function parseUrl(input: string): ParsedUrl {
  const clean = input.replace(/^https?:\/\/[^/]+/i, '');
  const [beforeHash] = clean.split('#');
  const qIndex = beforeHash.indexOf('?');
  const pathPart = qIndex >= 0 ? beforeHash.slice(0, qIndex) : beforeHash;
  const queryPart = qIndex >= 0 ? beforeHash.slice(qIndex + 1) : '';
  let path = normalizePath(pathPart || '/');
  const query: [string, string][] = [];
  if (queryPart) {
    for (const pair of queryPart.split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      const k = eq >= 0 ? pair.slice(0, eq) : pair;
      const v = eq >= 0 ? pair.slice(eq + 1) : '';
      query.push([decodeURIComponent(k.replace(/\+/g, ' ')), decodeURIComponent(v.replace(/\+/g, ' '))]);
    }
  }
  const raw = query.length > 0 ? path + '?' + query.map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&') : path;
  return { path, raw, query };
}

/** Resolves a link/form target against the current page path. */
export function resolveUrl(href: string, baseUrl: string): string {
  const h = href.trim();
  if (!h) return baseUrl.split('#')[0];
  if (/^(mailto:|tel:|javascript:|data:)/i.test(h)) return baseUrl;
  const baseNoHash = baseUrl.split('#')[0];
  if (h.startsWith('#')) return baseNoHash + h;
  if (h.startsWith('?')) return baseNoHash.split('?')[0] + h;
  let candidate = h;
  if (!/^https?:\/\//i.test(candidate) && !candidate.startsWith('/')) {
    const basePath = parseUrl(baseUrl).path;
    const dir = basePath.slice(0, basePath.lastIndexOf('/') + 1) || '/';
    candidate = dir + candidate;
  }
  const parsed = parseUrl(candidate);
  return parsed.raw;
}

export function buildQueryString(pairs: [string, string][]): string {
  if (pairs.length === 0) return '';
  return '?' + pairs.map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
}

/** Applies Set-Cookie headers to a simple name->value jar (with expiry/clearing). */
export function applySetCookies(headers: string[], jar: Record<string, string>): void {
  for (const header of headers) {
    const m = /^set-cookie:\s*([^=]+)=([^;]*)(.*)$/i.exec(header.trim());
    if (!m) continue;
    const name = m[1].trim();
    const value = decodeURIComponent(m[2].trim());
    const attrs = m[3] || '';
    const maxAge = /max-age=(-?\d+)/i.exec(attrs);
    const expired = /expires=([^;]+)/i.exec(attrs);
    let clear = false;
    if (maxAge && parseInt(maxAge[1], 10) <= 0) clear = true;
    if (expired) {
      const t = Date.parse(expired[1]);
      if (!Number.isNaN(t) && t < Date.now()) clear = true;
    }
    if (clear || value === '') delete jar[name];
    else jar[name] = value;
  }
}
