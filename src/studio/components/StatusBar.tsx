import { useAppStore } from '../../state/store';
import { st, stf } from '../studioI18n';
import { languageOfFile, useStudioStore } from '../studioStore';
import { IconDatabase } from '../../components/Icons';

export default function StatusBar() {
  const language = useAppStore((s) => s.language);
  const ready = useStudioStore((s) => s.ready);
  const activeTab = useStudioStore((s) => s.activeTab);
  const cursor = useStudioStore((s) => s.cursor);
  const dbInfo = useStudioStore((s) => s.dbInfo);
  return (
    <footer className="studio-status">
      <span className="status-item">
        <span className={'status-dot' + (ready ? ' is-on' : '')} />
        {ready ? st(language, 'sbReady') : st(language, 'sbStarting')}
      </span>
      {activeTab ? <span className="status-item status-muted">{languageOfFile(activeTab)}</span> : null}
      <span className="status-item status-muted">{stf(language, 'sbLnCol', { l: cursor.line, c: cursor.col })}</span>
      <span className="status-item">
        <IconDatabase size={12} />
        {dbInfo.length > 0 ? stf(language, 'sbDb', { n: dbInfo.length }) : st(language, 'sbDbNone')}
      </span>
      <span className="status-spacer" />
      <a className="status-link" href="#/" data-act="back-theater">
        {st(language, 'sbBack')} →
      </a>
    </footer>
  );
}
