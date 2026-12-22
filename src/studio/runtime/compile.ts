const NAMESPACE_HEADER =
  'namespace StudioApp; use PDO; use PDOException; use DateTime; use DateTimeImmutable; use DateTimeZone; use Exception; use RuntimeException; use InvalidArgumentException; use stdClass; use ArrayObject; use PDOStatement;';

/** True when the file contains PHP open tags (and must run through PHP). */
export function hasPhpTags(source: string): boolean {
  return /<\?(php|=)/i.test(source);
}

/**
 * Compiles a project PHP file for the StudioApp namespace: the page becomes
 * `<?php namespace StudioApp; use PDO; ... ?>` + the original source. The
 * namespace lets unqualified `new mysqli(...)`, `header()`, `setcookie()`
 * resolve to the runtime shim, while global PHP functions and constants still
 * fall back to the built-ins. Only the VFS copy is rewritten — files in
 * IndexedDB, the editor and exports stay untouched.
 */
export function compilePhpFile(source: string): string {
  const src = source.replace(/^\uFEFF/, '');
  const lead = /^\s*/.exec(src)?.[0] ?? '';
  const body = src.slice(lead.length);
  const decl = /^<\?php\s+(declare\s*\([^)]*\)\s*;)/i.exec(body);
  if (decl) {
    return '<?php ' + decl[1].trim() + ' ' + NAMESPACE_HEADER + ' ?>' + lead + body.slice(decl[0].length);
  }
  return '<?php ' + NAMESPACE_HEADER + ' ?>' + src;
}
