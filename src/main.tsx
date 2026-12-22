import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import { initEngine } from './engine/wasm';

async function boot(): Promise<void> {
  const container = document.getElementById('root');
  if (!container) throw new Error('Root container is missing');
  const root = createRoot(container);
  try {
    await initEngine();
    const { default: App } = await import('./App');
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (err) {
    root.render(
      <div className="boot-error">
        <h1>PHP Flow Studio could not start</h1>
        <p>
          The WebAssembly engine failed to load. Please refresh the page — and if you opened this file directly, serve it over HTTP
          instead of double-clicking it.
        </p>
        <pre>{String(err)}</pre>
      </div>,
    );
  }
}

void boot();
