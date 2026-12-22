import { useEffect, type CSSProperties } from 'react';
import { useAppStore } from '../state/store';
import { st } from './studioI18n';
import { useStudioStore } from './studioStore';
import StudioTopBar from './components/StudioTopBar';
import ActivityBar from './components/ActivityBar';
import ExplorerPanel from './components/ExplorerPanel';
import DatabasePanel from './components/DatabasePanel';
import TemplatesPanel from './components/TemplatesPanel';
import StudioEditor from './components/StudioEditor';
import PreviewPane from './components/PreviewPane';
import BottomPanel from './components/BottomPanel';
import StatusBar from './components/StatusBar';
import Sash from './components/Sash';
import NewProjectDialog from './components/NewProjectDialog';

function StudioBootScreen() {
  const language = useAppStore((s) => s.language);
  const bootError = useStudioStore((s) => s.bootError);
  const retryInit = useStudioStore((s) => s.retryInit);
  return (
    <div className="studio-boot">
      <div className="studio-boot-card">
        {bootError ? (
          <div className="studio-boot-error">
            <strong>{st(language, 'bootError')}</strong>
            <code>{bootError}</code>
            <button type="button" onClick={retryInit}>
              {st(language, 'retry')}
            </button>
          </div>
        ) : (
          <>
            <span className="studio-boot-spinner" aria-hidden="true" />
            <div className="studio-boot-copy">
              <strong>{st(language, 'booting')}</strong>
              <span>{st(language, 'bootingHint')}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function StudioApp() {
  const language = useAppStore((s) => s.language);
  const ready = useStudioStore((s) => s.ready);
  const init = useStudioStore((s) => s.init);
  const sidebarOpen = useStudioStore((s) => s.sidebarOpen);
  const sidebarTab = useStudioStore((s) => s.sidebarTab);
  const sidebarWidth = useStudioStore((s) => s.sidebarWidth);
  const previewWidth = useStudioStore((s) => s.previewWidth);
  const panelOpen = useStudioStore((s) => s.panelOpen);
  const panelHeight = useStudioStore((s) => s.panelHeight);
  const nudgeSidebarWidth = useStudioStore((s) => s.nudgeSidebarWidth);
  const nudgePreviewWidth = useStudioStore((s) => s.nudgePreviewWidth);
  const nudgePanelHeight = useStudioStore((s) => s.nudgePanelHeight);
  const toast = useStudioStore((s) => s.toast);
  const clearToast = useStudioStore((s) => s.clearToast);
  const newProjectOpen = useStudioStore((s) => s.newProject !== null);

  useEffect(() => {
    if (useStudioStore.getState().ready) void useStudioStore.getState().reload();
    else void init();
  }, [init]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => clearToast(toast.nonce), 2600);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  if (!ready) return <StudioBootScreen />;

  const sashLabel = st(language, 'sashAria');

  return (
    <div className="studio">
      <StudioTopBar />
      <div className="studio-body">
        <ActivityBar />
        {sidebarOpen ? (
          <>
            <aside className="studio-sidebar" style={{ width: sidebarWidth }}>
              {sidebarTab === 'explorer' ? <ExplorerPanel /> : sidebarTab === 'database' ? <DatabasePanel /> : <TemplatesPanel />}
            </aside>
            <Sash dir="v" ariaLabel={sashLabel} onDrag={(d) => nudgeSidebarWidth(d)} />
          </>
        ) : null}
        <div className="studio-main">
          <div className="studio-work">
            <div className="studio-editor-col">
              <StudioEditor />
            </div>
            <Sash dir="v" ariaLabel={sashLabel} onDrag={(d) => nudgePreviewWidth(-d)} />
            <div className="studio-preview-col" style={{ width: previewWidth, flexBasis: previewWidth } as CSSProperties}>
              <PreviewPane />
            </div>
          </div>
          {panelOpen ? <Sash dir="h" ariaLabel={sashLabel} onDrag={(d) => nudgePanelHeight(-d)} /> : null}
          <div className="studio-panel-col" style={{ height: panelOpen ? panelHeight : undefined }}>
            <BottomPanel />
          </div>
        </div>
      </div>
      <StatusBar />
      {newProjectOpen ? <NewProjectDialog /> : null}
      {toast ? (
        <div className={'studio-toast toast--' + toast.tone} role="status">
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}
