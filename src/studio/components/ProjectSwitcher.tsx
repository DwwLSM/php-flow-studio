import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../state/store';
import { biText, st, stf } from '../studioI18n';
import { useStudioStore } from '../studioStore';
import { templateById, templates } from '../templates';
import { IconChevronDown, IconCopy, IconFolder, IconPlus, IconTrash } from '../../components/Icons';

/**
 * Project switcher in the Studio top bar: saved projects (switch, rename,
 * duplicate, delete with inline confirm) plus read-only starter examples that
 * open the New Project dialog instead of overwriting anything.
 */
export default function ProjectSwitcher() {
  const language = useAppStore((s) => s.language);
  const projects = useStudioStore((s) => s.projects);
  const projectId = useStudioStore((s) => s.projectId);
  const projectName = useStudioStore((s) => s.projectName);
  const switchProject = useStudioStore((s) => s.switchProject);
  const renameProject = useStudioStore((s) => s.renameProject);
  const duplicateProject = useStudioStore((s) => s.duplicateProject);
  const deleteProject = useStudioStore((s) => s.deleteProject);
  const openNewProjectDialog = useStudioStore((s) => s.openNewProjectDialog);
  const showToast = useStudioStore((s) => s.showToast);

  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && e.target instanceof Node && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setRenaming(null);
      setConfirming(null);
    }
  }, [open]);

  const ordered = [...projects].sort((a, b) => {
    if (a.id === projectId) return -1;
    if (b.id === projectId) return 1;
    return b.updatedAt - a.updatedAt || a.name.localeCompare(b.name);
  });
  const starters = [templateById('blank'), ...templates.filter((t) => t.id !== 'blank')];
  const lastOne = projects.length <= 1;

  const commitRename = async (id: string) => {
    const next = renameValue.trim();
    setRenaming(null);
    if (!next) return;
    const ok = await renameProject(id, next);
    if (!ok) showToast('error', st(language, 'projectNameExists'));
  };

  return (
    <div className="project-switch" ref={ref}>
      <button
        type="button"
        className={'project-btn' + (open ? ' is-open' : '')}
        data-act="project-switcher"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={st(language, 'projectsAria') + ': ' + projectName}
        title={projectName}
        onClick={() => setOpen((v) => !v)}
      >
        <IconFolder size={13} />
        <span className="project-btn-name">{projectName}</span>
        <IconChevronDown size={12} />
      </button>

      {open ? (
        <div className="project-menu" role="dialog" aria-label={st(language, 'projectsAria')}>
          <div className="pm-section" data-section="my-projects">
            {st(language, 'myProjects')}
          </div>
          <div className="pm-list">
            {ordered.map((p) => {
              const active = p.id === projectId;
              if (renaming === p.id) {
                return (
                  <div className="pm-row pm-row--edit" key={p.id} data-project-id={p.id}>
                    <input
                      className="pm-input"
                      autoFocus
                      value={renameValue}
                      spellCheck={false}
                      aria-label={st(language, 'rename')}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void commitRename(p.id);
                        if (e.key === 'Escape') setRenaming(null);
                      }}
                      onBlur={() => setRenaming(null)}
                    />
                  </div>
                );
              }
              if (confirming === p.id) {
                return (
                  <div className="pm-confirm" key={p.id} data-project-id={p.id} data-confirm-delete={p.id}>
                    <span>{stf(language, 'deleteProjectConfirm', { name: p.name })}</span>
                    <div className="pm-confirm-actions">
                      <button
                        type="button"
                        className="pm-danger"
                        data-act="confirm-project-delete"
                        onClick={() => {
                          setConfirming(null);
                          void deleteProject(p.id).then(() => setOpen(false));
                        }}
                      >
                        {st(language, 'deleteBtn')}
                      </button>
                      <button type="button" className="pm-cancel" data-act="cancel-project-delete" onClick={() => setConfirming(null)}>
                        {st(language, 'cancel')}
                      </button>
                    </div>
                  </div>
                );
              }
              return (
                <div className={'pm-row' + (active ? ' is-active' : '')} key={p.id} data-project-id={p.id}>
                  <button
                    type="button"
                    className="pm-pick"
                    data-act="project-switch"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => {
                      if (!active) void switchProject(p.id);
                      setOpen(false);
                    }}
                  >
                    <span className="pm-dot" aria-hidden="true" />
                    <span className="pm-name">{p.name}</span>
                  </button>
                  <span className="pm-tools">
                    <button
                      type="button"
                      className="pm-tool"
                      data-act="project-rename"
                      title={st(language, 'rename')}
                      aria-label={st(language, 'rename') + ' ' + p.name}
                      onClick={() => {
                        setRenaming(p.id);
                        setRenameValue(p.name);
                      }}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      className="pm-tool"
                      data-act="project-duplicate"
                      title={st(language, 'duplicateProject')}
                      aria-label={st(language, 'duplicateProject') + ' ' + p.name}
                      onClick={() => {
                        setOpen(false);
                        void duplicateProject(p.id);
                      }}
                    >
                      <IconCopy size={12} />
                    </button>
                    <button
                      type="button"
                      className="pm-tool"
                      data-act="project-delete"
                      title={lastOne ? st(language, 'lastProjectHint') : st(language, 'deleteProject')}
                      aria-label={st(language, 'deleteProject') + ' ' + p.name}
                      disabled={lastOne}
                      onClick={() => setConfirming(p.id)}
                    >
                      <IconTrash size={12} />
                    </button>
                  </span>
                </div>
              );
            })}
          </div>

          <div className="pm-sep" />
          <div className="pm-section" data-section="starter-examples">
            {st(language, 'starterExamples')}
          </div>
          <div className="pm-list">
            {starters.map((t) => (
              <div className="pm-row pm-row--starter" key={t.id} data-starter={t.id}>
                <span className="pm-name">{biText(language, t.name)}</span>
                <button
                  type="button"
                  className="pm-clone"
                  data-act="project-clone-starter"
                  onClick={() => {
                    setOpen(false);
                    openNewProjectDialog(t.id);
                  }}
                >
                  <IconPlus size={11} />
                  <span>{st(language, 'loadStarter')}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
