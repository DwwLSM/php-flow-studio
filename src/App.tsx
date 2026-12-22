import { useEffect } from 'react';
import Header from './components/Header';
import EditorPane from './components/EditorPane';
import FlowCanvas from './components/FlowCanvas';
import BottomDock from './components/BottomDock';
import GlossaryProvider from './components/GlossaryProvider';
import { BASE_STEP_MS, useAppStore } from './state/store';
import { tr } from './i18n';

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

function useDocumentLanguage() {
  const language = useAppStore((s) => s.language);
  useEffect(() => {
    document.documentElement.lang = language === 'zh-Hant' ? 'zh-Hant' : language === 'zh-Hans' ? 'zh-Hans' : 'en';
    document.title = tr(language, 'docTitle');
  }, [language]);
}

export default function App() {
  useDebouncedRecompute();
  usePlaybackClock();
  useDocumentLanguage();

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
