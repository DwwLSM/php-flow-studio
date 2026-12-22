import { Suspense, lazy, useEffect, useState } from 'react';
import Header from './components/Header';
import EditorPane from './components/EditorPane';
import FlowCanvas from './components/FlowCanvas';
import BottomDock from './components/BottomDock';
import GlossaryProvider from './components/GlossaryProvider';
import { BASE_STEP_MS, useAppStore } from './state/store';
import { tr } from './i18n';

// Web Studio is code-split: the Learning Theater never downloads the
// PHP-Wasm runtime unless `#/studio` is actually opened.
const StudioApp = lazy(() => import('./studio/StudioApp'));

export function isStudioHash(hash: string): boolean {
  return hash === '#/studio' || hash.startsWith('#/studio/') || hash.startsWith('#/studio?');
}

function useHashRoute(): 'theater' | 'studio' {
  const [route, setRoute] = useState<'theater' | 'studio'>(() =>
    typeof window !== 'undefined' && isStudioHash(window.location.hash) ? 'studio' : 'theater',
  );
  useEffect(() => {
    const onHash = () => setRoute(isStudioHash(window.location.hash) ? 'studio' : 'theater');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

function useDebouncedRecompute() {
  const code = useAppStore((s) => s.code);
  const inputs = useAppStore((s) => s.inputs);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      useAppStore.getState().recompute();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [code, inputs]);
}

function usePlaybackClock() {
  const playing = useAppStore((s) => s.playing);
  const cursor = useAppStore((s) => s.cursor);
  const speed = useAppStore((s) => s.speed);
  const stepCount = useAppStore((s) => s.result.trace.steps.length);

  useEffect(() => {
    if (!playing) return;
    const last = stepCount - 1;
    if (last < 0) {
      useAppStore.setState({ playing: false });
      return;
    }
    if (cursor >= last) {
      useAppStore.getState().finish();
      return;
    }
    const timer = window.setTimeout(() => useAppStore.getState().advance(), BASE_STEP_MS / speed);
    return () => window.clearTimeout(timer);
  }, [playing, cursor, speed, stepCount]);
}

function useDocumentLanguage(route: 'theater' | 'studio') {
  const language = useAppStore((s) => s.language);
  useEffect(() => {
    document.documentElement.lang = language === 'zh-Hant' ? 'zh-Hant' : language === 'zh-Hans' ? 'zh-Hans' : 'en';
    document.title = tr(language, route === 'studio' ? 'docTitleStudio' : 'docTitle');
  }, [language, route]);
}

function StudioBoot() {
  const language = useAppStore((s) => s.language);
  return (
    <div className="studio-boot">
      <div className="studio-boot-card">
        <span className="studio-boot-spinner" aria-hidden="true" />
        <span>{tr(language, 'studioLoading')}</span>
      </div>
    </div>
  );
}

export default function App() {
  const route = useHashRoute();
  useDebouncedRecompute();
  usePlaybackClock();
  useDocumentLanguage(route);

  useEffect(() => {
    if (route === 'studio') useAppStore.setState({ playing: false });
  }, [route]);

  if (route === 'studio') {
    return (
      <Suspense fallback={<StudioBoot />}>
        <StudioApp />
      </Suspense>
    );
  }

  return (
    <GlossaryProvider>
      <div className="app">
        <div className="aurora" aria-hidden="true">
          <span className="aurora-blob aurora-blob--a" />
          <span className="aurora-blob aurora-blob--b" />
          <span className="aurora-blob aurora-blob--c" />
        </div>
        <Header />
        <main className="workspace">
          <EditorPane />
          <FlowCanvas />
        </main>
        <BottomDock />
      </div>
    </GlossaryProvider>
  );
}
