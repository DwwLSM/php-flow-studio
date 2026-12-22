import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAppStore } from '../../state/store';
import { biText, st } from '../studioI18n';
import { useStudioStore } from '../studioStore';
import { templateById, templates } from '../templates';
import { cleanProjectName, DEFAULT_PROJECT_NAME, projectKey, templateProjectName, uniqueProjectName } from '../projects';
import { IconX } from '../../components/Icons';

/**
 * "+ New Project" dialog: name + starter choice (blank first). Creating a
 * project always adds a fresh, isolated project — it never overwrites one.
 */
export default function NewProjectDialog() {
  const language = useAppStore((s) => s.language);
  const newProject = useStudioStore((s) => s.newProject);
  const projects = useStudioStore((s) => s.projects);
  const createProject = useStudioStore((s) => s.createProject);
  const closeNewProjectDialog = useStudioStore((s) => s.closeNewProjectDialog);

  // Mounted only while the dialog is open, so the initial state can come
  // straight from the requested template (no stale name from a previous open).
  const initialTemplate = newProject?.templateId || 'blank';
  const [templateId, setTemplateId] = useState(initialTemplate);
  const [name, setName] = useState(() =>
    uniqueProjectName(templateProjectName(initialTemplate), useStudioStore.getState().projects.map((p) => p.name)),
  );
  const [busy, setBusy] = useState(false);
  const nameTouched = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const options = useMemo(() => [templateById('blank'), ...templates.filter((t) => t.id !== 'blank')], []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeNewProjectDialog();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
    };
  }, [closeNewProjectDialog]);

  if (!newProject) return null;

  const trimmed = cleanProjectName(name);
  const exists = trimmed.length > 0 && projects.some((p) => projectKey(p.name) === projectKey(trimmed));
  const error = trimmed.length === 0 ? st(language, 'projectNameRequired') : exists ? st(language, 'projectNameExists') : '';
  const canCreate = !error && !busy;

  const pickTemplate = (id: string) => {
    setTemplateId(id);
    if (!nameTouched.current) {
      setName(uniqueProjectName(templateProjectName(id), useStudioStore.getState().projects.map((p) => p.name)));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    setBusy(true);
    await createProject({ name: trimmed, templateId });
    setBusy(false);
  };

  return (
    <div
      className="studio-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeNewProjectDialog();
      }}
    >
      <form
        className="studio-modal"
        role="dialog"
        aria-modal="true"
        aria-label={st(language, 'newProjectTitle')}
        data-dialog="new-project"
        onSubmit={(e) => void submit(e)}
      >
        <div className="np-head">
          <div>
            <span className="np-kicker">{st(language, 'newProjectKicker')}</span>
            <h2>{st(language, 'newProjectTitle')}</h2>
          </div>
          <button
            type="button"
            className="np-close"
            data-act="close-new-project"
            aria-label={st(language, 'cancel')}
            onClick={closeNewProjectDialog}
          >
            <IconX size={14} />
          </button>
        </div>

        <label className="np-field">
          <span className="np-label">{st(language, 'projectNameLabel')}</span>
          <input
            ref={inputRef}
            className="np-input"
            data-field="project-name"
            value={name}
            spellCheck={false}
            autoComplete="off"
            placeholder={DEFAULT_PROJECT_NAME}
            aria-invalid={!!error}
            onChange={(e) => {
              nameTouched.current = true;
              setName(e.target.value);
            }}
          />
          {error ? (
            <span className="np-error" data-error="project-name">
              {error}
            </span>
          ) : (
            <span className="np-hint">{st(language, 'projectNameHint')}</span>
          )}
        </label>

        <div className="np-label" id="np-template-label">
          {st(language, 'chooseTemplate')}
        </div>
        <div className="np-options" role="radiogroup" aria-labelledby="np-template-label">
          {options.map((t) => (
            <label key={t.id} className={'np-option' + (templateId === t.id ? ' is-on' : '')} data-template-option={t.id}>
              <input type="radio" name="np-template" value={t.id} checked={templateId === t.id} onChange={() => pickTemplate(t.id)} />
              <span className="np-option-copy">
                <span className="np-option-name">{biText(language, t.name)}</span>
                <span className="np-option-desc">{biText(language, t.description)}</span>
                <span className="np-option-files">{t.order.join(' · ')}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="np-actions">
          <button type="button" className="np-btn" data-act="cancel-new-project" onClick={closeNewProjectDialog}>
            {st(language, 'cancel')}
          </button>
          <button type="submit" className="np-btn np-btn--primary" data-act="create-project" disabled={!canCreate}>
            {st(language, 'createProjectBtn')}
          </button>
        </div>
      </form>
    </div>
  );
}
