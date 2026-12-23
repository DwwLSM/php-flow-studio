import { useRef } from 'react';
import { useAppStore } from '../../state/store';
import { biText, st } from '../studioI18n';
import { useStudioStore } from '../studioStore';
import { templates } from '../templates';
import { IconDownload, IconFiles, IconUpload } from '../../components/Icons';

export default function TemplatesPanel() {
  const language = useAppStore((s) => s.language);
  const templateId = useStudioStore((s) => s.templateId);
  const openNewProjectDialog = useStudioStore((s) => s.openNewProjectDialog);
  const exportZip = useStudioStore((s) => s.exportZip);
  const exportSchema = useStudioStore((s) => s.exportSchema);
  const importProjectZip = useStudioStore((s) => s.importProjectZip);
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="templates-panel">
      <div className="side-head templates-head">
        <span className="side-title">{st(language, 'starterExamples')}</span>
      </div>

      <div className="tpl-list" data-scroll="templates" aria-label={st(language, 'starterExamples')}>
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
              <div className="starter-side">
                {current ? <span className="starter-badge">{st(language, 'currentBadge')}</span> : null}
                <button
                  type="button"
                  className="starter-btn"
                  data-act="clone-template-panel"
                  onClick={() => openNewProjectDialog(t.id)}
                >
                  {st(language, 'loadStarter')}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="tpl-export" data-section="export-project">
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
          <button type="button" className="export-btn" data-act="import-zip" onClick={() => fileRef.current?.click()}>
            <IconUpload size={14} />
            <span>{st(language, 'tplImportZip')}</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".zip,application/zip"
            className="import-file-input"
            data-act="import-zip-input"
            aria-label={st(language, 'tplImportZip')}
            onChange={(e) => {
              const input = e.currentTarget;
              const file = input.files && input.files[0];
              input.value = '';
              if (file) void importProjectZip(file);
            }}
          />
        </div>
        <p className="export-hint import-hint">{st(language, 'tplImportHint')}</p>
      </div>
    </div>
  );
}
