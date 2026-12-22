import { useAppStore } from '../../state/store';
import { biText, st } from '../studioI18n';
import { useStudioStore } from '../studioStore';
import { templates } from '../templates';
import { IconDownload, IconFiles } from '../../components/Icons';

export default function TemplatesPanel() {
  const language = useAppStore((s) => s.language);
  const templateId = useStudioStore((s) => s.templateId);
  const loadTemplate = useStudioStore((s) => s.loadTemplate);
  const exportZip = useStudioStore((s) => s.exportZip);
  const exportSchema = useStudioStore((s) => s.exportSchema);

  return (
    <div className="panel-scroll templates-panel">
      <div className="side-head">
        <span className="side-title">{st(language, 'tplTitle')}</span>
      </div>

      <div className="tpl-list">
        {templates.map((t) => {
          const current = templateId === t.id;
          return (
            <div className={'tpl-card' + (current ? ' is-current' : '')} key={t.id} data-template-card={t.id}>
              <div className="tpl-copy">
                <span className="tpl-name">{biText(language, t.name)}</span>
                <span className="tpl-desc">{biText(language, t.description)}</span>
                <span className="tpl-files">
                  {t.order.map((f) => (
                    <span className="tpl-file" key={f}>
                      {f}
                    </span>
                  ))}
                </span>
              </div>
              {current ? (
                <span className="starter-badge">{st(language, 'currentBadge')}</span>
              ) : (
                <button type="button" className="starter-btn" data-act="load-template-panel" onClick={() => void loadTemplate(t.id)}>
                  {st(language, 'loadStarter')}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="side-sep" />
      <div className="side-section-title">{st(language, 'tplExportTitle')}</div>
      <p className="export-hint">{st(language, 'tplExportHint')}</p>
      <div className="export-actions">
        <button type="button" className="export-btn export-btn--primary" data-act="export-zip" onClick={() => void exportZip()}>
          <IconDownload size={14} />
          <span>{st(language, 'tplExportZip')}</span>
        </button>
        <button type="button" className="export-btn" data-act="export-schema" onClick={() => void exportSchema()}>
          <IconFiles size={14} />
          <span>{st(language, 'dbExportSchema')}</span>
        </button>
      </div>
    </div>
  );
}
