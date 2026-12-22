import { StrictMode, type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import { initEngine } from './engine/wasm';
import { errorMessage, installStaleChunkGuard, isStaleChunkMessage, recoverFromStaleChunk } from './bootGuard';
import { normalizeLanguage, tr } from './i18n';
import type { Language } from './engine/types';

// Installed before any dynamic import so stale lazy chunks reload instead of
// surfacing as a misleading "WebAssembly engine failed" screen.
installStaleChunkGuard();

function bootLanguage(): Language {
  try {
    const raw = localStorage.getItem('php-flow-studio:v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { language?: string };
      if (parsed.language) return normalizeLanguage(parsed.language);
    }
  } catch {
    // fall through to the browser locale
  }
  if (typeof navigator !== 'undefined') return normalizeLanguage(navigator.language);
  return 'en';
}

function renderBootFailure(root: Root, err: unknown, kind: 'engine' | 'module'): void {
  const lang = bootLanguage();
  const msg = errorMessage(err);
  const stale = isStaleChunkMessage(msg);
  const title = stale ? tr(lang, 'bootFailStaleTitle') : kind === 'engine' ? tr(lang, 'bootFailEngineTitle') : tr(lang, 'bootFailChunkTitle');
  const body = stale ? tr(lang, 'bootFailStaleBody') : kind === 'engine' ? tr(lang, 'bootFailEngineBody') : tr(lang, 'bootFailChunkBody');
  root.render(
    <div className="boot-error" role="alert" data-boot-error={stale ? 'stale' : kind}>
      <h1>{title}</h1>
      <p>{body}</p>
      <div className="boot-error-actions">
        <button type="button" data-act="boot-reload" onClick={() => window.location.reload()}>
          {tr(lang, 'reloadPage')}
        </button>
      </div>
      <pre>{msg}</pre>
    </div>,
  );
}

async function boot(): Promise<void> {
  const container = document.getElementById('root');
  if (!container) throw new Error('Root container is missing');
  const root = createRoot(container);

  try {
    await initEngine();
  } catch (err) {
    if (recoverFromStaleChunk(err)) return;
    renderBootFailure(root, err, 'engine');
    return;
  }

  let App: ComponentType;
  try {
    const mod = await import('./App');
    App = mod.default;
  } catch (err) {
    if (recoverFromStaleChunk(err)) return;
    renderBootFailure(root, err, 'module');
    return;
  }

  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void boot();
