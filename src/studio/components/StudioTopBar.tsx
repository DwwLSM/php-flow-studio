import { useAppStore } from '../../state/store';
import { LANGS, tr } from '../../i18n';
import { st } from '../studioI18n';
import { useStudioStore } from '../studioStore';
import SettingsMenu from '../../components/SettingsMenu';
import ProjectSwitcher from './ProjectSwitcher';
import { IconLogo, IconSave } from '../../components/Icons';

export default function StudioTopBar() {
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const dirty = useStudioStore((s) => s.dirty);
  const navBusy = useStudioStore((s) => s.navBusy);
  const reload = useStudioStore((s) => s.reload);
  const markSaved = useStudioStore((s) => s.markSaved);
  const showToast = useStudioStore((s) => s.showToast);
  const openNewProjectDialog = useStudioStore((s) => s.openNewProjectDialog);
  const anyDirty = Object.values(dirty).some(Boolean);

  const saveAndRun = async () => {
    markSaved();
    await reload();
    showToast('ok', st(language, 'savedToast'));
  };

  return (
    <header className="studio-topbar">
      <div className="studio-brand">
        <span className="studio-mark">
          <IconLogo size={15} />
        </span>
        <span className="studio-brand-name">PHP Flow Studio</span>
        <span className="studio-brand-sep">/</span>
        <span className="studio-brand-mode">{st(language, 'studioTitle')}</span>
      </div>
      <ProjectSwitcher />
      <button
        type="button"
        className="studio-newproj"
        data-act="new-project"
        aria-label={st(language, 'newProject')}
        onClick={() => openNewProjectDialog()}
      >
        <span className="np-full">{st(language, 'newProject')}</span>
        <span className="np-short">{st(language, 'newProjectShort')}</span>
      </button>
      <span className="studio-topbar-sub">{st(language, 'studioSub')}</span>
      <div className="studio-topbar-actions">
        <button
          type="button"
          className={'studio-save' + (anyDirty ? ' is-dirty' : '')}
          data-act="studio-save"
          onClick={() => void saveAndRun()}
          disabled={navBusy}
        >
          <IconSave size={14} />
          <span className="save-label">{st(language, 'saveRun')}</span>
        </button>
        <div className="lang-switch" role="group" aria-label={tr(language, 'langAria')}>
          {LANGS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-lang={opt.id}
              className={language === opt.id ? 'is-on' : ''}
              onClick={() => setLanguage(opt.id)}
              aria-pressed={language === opt.id}
              title={opt.label}
            >
              {opt.short}
            </button>
          ))}
        </div>
        <SettingsMenu mode="studio" />
      </div>
    </header>
  );
}
