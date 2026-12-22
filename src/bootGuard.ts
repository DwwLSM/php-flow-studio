/**
 * Stale-chunk recovery.
 *
 * After a new deploy replaces hashed assets, a browser that still holds an
 * older cached index.html (or an older entry bundle) can fail to fetch a lazy
 * chunk or a hashed wasm asset. Reloading once fetches the new index.html;
 * the sessionStorage flag makes sure a still-broken deploy can never loop.
 */
export const STALE_RELOAD_FLAG = 'php-flow-studio:stale-chunk-reload';

const STALE_PATTERNS: RegExp[] = [
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Loading chunk [\w.-]+ failed/i,
  /Loading CSS chunk [\w.-]+ failed/i,
  /Unable to preload CSS/i,
  /vite:preloadError/i,
  /Failed to load module script/i,
  /Engine download failed \((?:403|404)\)/i,
  /Failed to fetch(?: |$)/i,
  /NetworkError when attempting to fetch resource/i,
  /^Load failed(?: |$)/i,
];

export function isStaleChunkMessage(message: string): boolean {
  const text = message || '';
  return STALE_PATTERNS.some((re) => re.test(text));
}

/** Normalises anything thrown / event payloads into a single message. */
export function errorMessage(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) return (error.name ? error.name + ': ' : '') + error.message;
  const shaped = error as { message?: unknown; payload?: unknown };
  if (typeof shaped.message === 'string') return shaped.message;
  if (shaped.payload !== undefined) return errorMessage(shaped.payload);
  return String(error);
}

export type ReloadDecision = 'reload' | 'give-up' | 'ignore';

/** Pure decision: only a stale-chunk failure, and only once per session. */
export function staleReloadDecision(message: string, alreadyTried: boolean): ReloadDecision {
  if (!isStaleChunkMessage(message)) return 'ignore';
  return alreadyTried ? 'give-up' : 'reload';
}

function reloadAlreadyTried(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(STALE_RELOAD_FLAG) === '1';
  } catch {
    return true;
  }
}

function markReloadTried(): void {
  try {
    sessionStorage.setItem(STALE_RELOAD_FLAG, '1');
  } catch {
    // storage unavailable: the in-page fallback message still works
  }
}

/**
 * Triggers a guarded one-time reload when the failure looks like a stale
 * deployment chunk. Returns true when the reload was started.
 */
export function recoverFromStaleChunk(error: unknown): boolean {
  const decision = staleReloadDecision(errorMessage(error), reloadAlreadyTried());
  if (decision !== 'reload') return false;
  markReloadTried();
  if (typeof window !== 'undefined') window.location.reload();
  return true;
}

/** Installs the Vite preload-error listener before any lazy chunk is requested. */
export function installStaleChunkGuard(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('vite:preloadError', (event) => {
    const e = event as Event & { payload?: unknown };
    const message = errorMessage(e.payload) || 'vite:preloadError';
    if (recoverFromStaleChunk(message)) e.preventDefault();
  });
}
