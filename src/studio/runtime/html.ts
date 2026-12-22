/**
 * Prepares PHP output for the preview iframe: local CSS/JS files are inlined
 * and a strict CSP keeps the frame from making stray network requests (so
 * missing assets never turn into 404 noise). Links and forms are intercepted
 * from the parent through the same-origin srcdoc document.
 */

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

export function inlinePreviewAssets(html: string, files: Record<string, string>, basePath: string): string {
  const resolveLocal = (href: string): string | null => {
    const h = href.trim().split('?')[0].split('#')[0];
    if (!h || /^(https?:)?\/\//i.test(h) || h.startsWith('data:')) return null;
    const baseDir = basePath.slice(0, basePath.lastIndexOf('/') + 1) || '/';
    const joined = h.startsWith('/') ? h : baseDir + h;
    const parts: string[] = [];
    for (const part of joined.split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') parts.pop();
      else parts.push(part);
    }
    return '/' + parts.join('/');
  };

  let out = html;
  // Inline project stylesheets; drop every other <link>.
  out = out.replace(/<link\b[^>]*>/gi, (tag) => {
    if (!/rel\s*=\s*["']?stylesheet/i.test(tag)) return '';
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1] ?? '';
    const local = resolveLocal(href);
    if (local && typeof files[local] === 'string') {
      return '<style data-source="' + escapeAttr(local) + '">\n' + files[local] + '\n</style>';
    }
    return '';
  });
  // Inline local scripts; drop missing ones.
  out = out.replace(/<script\b([^>]*)>\s*<\/script>/gi, (tag, attrs: string) => {
    const src = /src\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
    if (!src) return tag;
    const local = resolveLocal(src);
    if (local && typeof files[local] === 'string') {
      return '<script data-source="' + escapeAttr(local) + '">\n' + files[local].replace(/<\/script/gi, '<\\/script') + '\n</script>';
    }
    return '';
  });

  const csp = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data: blob:; font-src data:; form-action \'none\'">';
  if (/<head[^>]*>/i.test(out)) out = out.replace(/<head([^>]*)>/i, '<head$1>' + csp);
  else if (/<html[^>]*>/i.test(out)) out = out.replace(/<html([^>]*)>/i, '<html$1><head>' + csp + '</head>');
  else out = csp + out;
  return out;
}

export function textDocument(text: string): string {
  const safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">' +
    '<style>body{margin:0;background:#0b1020;color:#dbe4f5;font:13px/1.5 ui-monospace,Menlo,monospace}pre{margin:0;padding:16px;white-space:pre-wrap;word-break:break-word}</style></head><body><pre>' +
    safe +
    '</pre></body></html>'
  );
}
