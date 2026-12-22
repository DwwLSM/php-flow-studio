import { useMemo, useState } from 'react';
import { useAppStore } from '../../state/store';
import { biText, st } from '../studioI18n';
import { useStudioStore } from '../studioStore';
import { templates } from '../templates';
import { IconChevronDown, IconChevronRight, IconFiles, IconFolder, IconPlus, IconTrash } from '../../components/Icons';

interface TreeDir {
  path: string;
  name: string;
  dirs: TreeDir[];
  files: string[];
}

function buildTree(files: string[], folders: string[]): TreeDir {
  const root: TreeDir = { path: '/', name: '', dirs: [], files: [] };
  const map = new Map<string, TreeDir>();
  map.set('/', root);
  const ensureDir = (dirPath: string): TreeDir => {
    const hit = map.get(dirPath);
    if (hit) return hit;
    const idx = dirPath.lastIndexOf('/');
    const parent = ensureDir(idx <= 0 ? '/' : dirPath.slice(0, idx));
    const node: TreeDir = { path: dirPath, name: dirPath.slice(idx + 1), dirs: [], files: [] };
    parent.dirs.push(node);
    map.set(dirPath, node);
    return node;
  };
  for (const f of folders) {
    const clean = f.replace(/\/+$/, '');
    if (clean && clean !== '/') ensureDir(clean);
  }
  for (const p of files) {
    if (!p.startsWith('/')) continue;
    const idx = p.lastIndexOf('/');
    ensureDir(idx <= 0 ? '/' : p.slice(0, idx)).files.push(p);
  }
  const sortDir = (d: TreeDir) => {
    d.dirs.sort((a, b) => a.name.localeCompare(b.name));
    d.files.sort((a, b) => a.localeCompare(b));
    d.dirs.forEach(sortDir);
  };
  sortDir(root);
  return root;
}

export default function ExplorerPanel() {
  const language = useAppStore((s) => s.language);
  const files = useStudioStore((s) => s.files);
  const folders = useStudioStore((s) => s.folders);
  const fileOrder = useStudioStore((s) => s.fileOrder);
  const activeTab = useStudioStore((s) => s.activeTab);
  const dirty = useStudioStore((s) => s.dirty);
  const templateId = useStudioStore((s) => s.templateId);
  const openFile = useStudioStore((s) => s.openFile);
  const createFile = useStudioStore((s) => s.createFile);
  const createFolder = useStudioStore((s) => s.createFolder);
  const renameFile = useStudioStore((s) => s.renameFile);
  const deleteFile = useStudioStore((s) => s.deleteFile);
  const openNewProjectDialog = useStudioStore((s) => s.openNewProjectDialog);

  const [creating, setCreating] = useState<'file' | 'folder' | null>(null);
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const tree = useMemo(() => buildTree(fileOrder.filter((p) => p in files), folders), [fileOrder, files, folders]);

  const toggleDir = (path: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const commitCreate = () => {
    const name = newName.trim();
    if (name && creating === 'file') createFile(name);
    if (name && creating === 'folder') createFolder(name);
    setCreating(null);
    setNewName('');
  };

  const commitRename = (oldPath: string) => {
    const next = renameValue.trim();
    if (next && next !== oldPath) renameFile(oldPath, next);
    setRenaming(null);
    setRenameValue('');
  };

  const renderDir = (dir: TreeDir, depth: number): React.ReactNode[] => {
    const rows: React.ReactNode[] = [];
    for (const sub of dir.dirs) {
      const isCollapsed = collapsed.has(sub.path);
      rows.push(
        <div
          key={'dir:' + sub.path}
          className="tree-row tree-dir"
          style={{ paddingLeft: 8 + depth * 13 }}
          onClick={() => toggleDir(sub.path)}
          data-folder={sub.path}
        >
          <span className="tree-caret">{isCollapsed ? <IconChevronRight size={12} /> : <IconChevronDown size={12} />}</span>
          <span className="tree-ico">
            <IconFolder size={13} />
          </span>
          <span className="tree-name">{sub.name}</span>
        </div>,
      );
      if (!isCollapsed) rows.push(...renderDir(sub, depth + 1));
    }
    for (const p of dir.files) {
      const base = p.slice(p.lastIndexOf('/') + 1);
      if (renaming === p) {
        rows.push(
          <div key={'file:' + p} className="tree-row tree-file is-active" style={{ paddingLeft: 10 + depth * 13 }}>
            <span className="tree-ico">
              <IconFiles size={13} />
            </span>
            <input
              className="tree-input"
              autoFocus
              value={renameValue}
              spellCheck={false}
              aria-label={st(language, 'rename')}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename(p);
                if (e.key === 'Escape') setRenaming(null);
              }}
              onBlur={() => setRenaming(null)}
            />
          </div>,
        );
        continue;
      }
      rows.push(
        <div
          key={'file:' + p}
          className={'tree-row tree-file' + (activeTab === p ? ' is-active' : '')}
          style={{ paddingLeft: 10 + depth * 13 }}
          data-file={p}
          onClick={() => openFile(p)}
        >
          <span className="tree-ico">
            <IconFiles size={13} />
          </span>
          <span className="tree-name">{base}</span>
          {dirty[p] ? <span className="tree-dirty" title={st(language, 'unsavedTitle')} /> : null}
          <span className="tree-actions">
            <button
              type="button"
              className="tree-act"
              title={st(language, 'rename')}
              aria-label={st(language, 'rename') + ' ' + base}
              onClick={(e) => {
                e.stopPropagation();
                setRenaming(p);
                setRenameValue(p);
              }}
            >
              ✎
            </button>
            <button
              type="button"
              className="tree-act"
              title={st(language, 'deleteFile')}
              aria-label={st(language, 'deleteFile') + ' ' + base}
              onClick={(e) => {
                e.stopPropagation();
                deleteFile(p);
              }}
            >
              <IconTrash size={12} />
            </button>
          </span>
        </div>,
      );
    }
    return rows;
  };

  return (
    <div className="panel-scroll explorer-panel">
      <div className="side-head">
        <span className="side-title">{st(language, 'explorerTitle')}</span>
        <div className="side-actions">
          <button
            type="button"
            className="side-act"
            data-act="new-file"
            title={st(language, 'newFile')}
            aria-label={st(language, 'newFile')}
            onClick={() => {
              setCreating('file');
              setNewName('');
            }}
          >
            <IconPlus size={13} />
          </button>
          <button
            type="button"
            className="side-act"
            data-act="new-folder"
            title={st(language, 'newFolder')}
            aria-label={st(language, 'newFolder')}
            onClick={() => {
              setCreating('folder');
              setNewName('');
            }}
          >
            <IconFolder size={13} />
          </button>
        </div>
      </div>

      {creating ? (
        <div className="tree-create">
          <input
            className="tree-input"
            autoFocus
            value={newName}
            spellCheck={false}
            placeholder={creating === 'file' ? st(language, 'fileNamePlaceholder') : st(language, 'folderNamePlaceholder')}
            aria-label={creating === 'file' ? st(language, 'newFile') : st(language, 'newFolder')}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitCreate();
              if (e.key === 'Escape') {
                setCreating(null);
                setNewName('');
              }
            }}
            onBlur={() => {
              if (!newName.trim()) setCreating(null);
            }}
          />
        </div>
      ) : null}

      <div className="tree" role="tree" aria-label={st(language, 'explorerTitle')}>
        {fileOrder.length === 0 && folders.length === 0 ? (
          <div className="side-empty">{st(language, 'emptyExplorer')}</div>
        ) : (
          renderDir(tree, 0)
        )}
      </div>

      <div className="side-sep" />
      <div className="side-section-title">{st(language, 'startersTitle')}</div>
      <div className="starters">
        {templates.map((t) => {
          const current = templateId === t.id;
          return (
            <div className={'starter' + (current ? ' is-current' : '')} key={t.id} data-template={t.id}>
              <div className="starter-copy">
                <span className="starter-name">{biText(language, t.name)}</span>
                <span className="starter-desc">{biText(language, t.description)}</span>
              </div>
              <div className="starter-side">
                {current ? <span className="starter-badge">{st(language, 'currentBadge')}</span> : null}
                <button type="button" className="starter-btn" data-act="clone-template" onClick={() => openNewProjectDialog(t.id)}>
                  {st(language, 'loadStarter')}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
