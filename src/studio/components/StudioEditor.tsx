import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { EditorState, StateEffect, StateField, type Extension, type Range } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view';
import { HighlightStyle, bracketMatching, foldGutter, foldKeymap, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { php } from '@codemirror/lang-php';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { MySQL, sql } from '@codemirror/lang-sql';
import { html } from '@codemirror/lang-html';
import { useAppStore } from '../../state/store';
import { st } from '../studioI18n';
import { useStudioStore } from '../studioStore';
import { useStudioUi } from '../studioUi';
import { IconFiles, IconX } from '../../components/Icons';

const studioHighlight = HighlightStyle.define([
  { tag: t.keyword, color: '#c4b5fd' },
  { tag: [t.string, t.special(t.string)], color: '#a7f3d0' },
  { tag: [t.number, t.bool, t.null], color: '#fdba74' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#64748b', fontStyle: 'italic' },
  { tag: [t.variableName, t.special(t.variableName)], color: '#93c5fd' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#fcd34d' },
  { tag: [t.propertyName, t.attributeName], color: '#f9a8d4' },
  { tag: [t.tagName, t.angleBracket], color: '#f472b6' },
  { tag: [t.typeName, t.className, t.namespace], color: '#67e8f9' },
  { tag: [t.operator, t.punctuation, t.separator], color: '#94a3b8' },
  { tag: [t.meta, t.processingInstruction], color: '#fbbf24' },
]);

// Explicit dark CodeMirror theme: the Studio editor sits on a dark surface, so
// the default light base theme (black caret, pale selection) is unreadable.
const studioTheme = EditorView.theme(
  {
    '&': { color: '#e7eefb', backgroundColor: 'transparent', height: '100%' },
    '.cm-content': { caretColor: '#F8FAFC' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#F8FAFC', borderLeftWidth: '2px', marginLeft: '-1px' },
    '.cm-activeLine': { backgroundColor: 'rgba(56, 189, 248, 0.08)' },
    '.cm-activeLineGutter': { backgroundColor: 'rgba(56, 189, 248, 0.1)', color: '#bfe6ff' },
    // Child selector beats CodeMirror's base &dark selection background.
    '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
      backgroundColor: 'rgba(56, 189, 248, 0.32)',
    },
    '.cm-content ::selection': { backgroundColor: 'rgba(56, 189, 248, 0.32)' },
    '&.cm-focused': { outline: 'none' },
  },
  { dark: true },
);

const setErrorLines = StateEffect.define<number[]>();

const errorField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(setErrorLines)) {
        const marks: Range<Decoration>[] = [];
        const doc = tr.state.doc;
        for (const line of e.value) {
          if (line >= 1 && line <= doc.lines) marks.push(Decoration.line({ class: 'cm-studio-error' }).range(doc.line(line).from));
        }
        return Decoration.set(marks, true);
      }
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

function languageFor(path: string): Extension[] {
  if (path.endsWith('.php')) return [php()];
  if (path.endsWith('.css')) return [css()];
  if (path.endsWith('.js') || path.endsWith('.mjs')) return [javascript()];
  if (path.endsWith('.sql')) return [sql({ dialect: MySQL })];
  if (path.endsWith('.html') || path.endsWith('.htm')) return [html()];
  return [];
}

async function saveAndReload(): Promise<void> {
  const s = useStudioStore.getState();
  s.markSaved();
  await s.reload();
  s.showToast('ok', st(useAppStore.getState().language, 'savedToast'));
}

export default function StudioEditor() {
  const language = useAppStore((s) => s.language);
  const activeTab = useStudioStore((s) => s.activeTab);
  const content = useStudioStore((s) => (s.activeTab && s.files[s.activeTab] !== undefined ? s.files[s.activeTab] : null));
  const openTabs = useStudioStore((s) => s.openTabs);
  const dirty = useStudioStore((s) => s.dirty);
  const errors = useStudioStore((s) => s.errors);
  const jump = useStudioStore((s) => s.jump);
  const editorEpoch = useStudioStore((s) => s.editorEpoch);
  const openFile = useStudioStore((s) => s.openFile);
  const closeTab = useStudioStore((s) => s.closeTab);
  const fontSize = useStudioUi((s) => s.fontSize);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const activeRef = useRef(activeTab);
  activeRef.current = activeTab;
  const hasContent = content !== null;

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !hasContent) return undefined;
    const path = activeRef.current;
    const initial = useStudioStore.getState().files[path] ?? '';
    const state = EditorState.create({
      doc: initial,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        dropCursor(),
        EditorState.tabSize.of(2),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        foldGutter(),
        syntaxHighlighting(studioHighlight, { fallback: true }),
        studioTheme,
        errorField,
        keymap.of([
          {
            key: 'Mod-s',
            preventDefault: true,
            run: () => {
              void saveAndReload();
              return true;
            },
          },
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...foldKeymap,
        ]),
        languageFor(path),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) useStudioStore.getState().setFile(activeRef.current, u.state.doc.toString());
          if (u.selectionSet || u.docChanged) {
            const pos = u.state.selection.main.head;
            const line = u.state.doc.lineAt(pos);
            useStudioStore.getState().setCursor({ line: line.number, col: pos - line.from + 1 });
          }
        }),
      ],
    });
    const view = new EditorView({ state, parent: host });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [activeTab, hasContent, editorEpoch]);

  const errorLines = useMemo(
    () =>
      errors
        .filter((e) => e.file === activeTab)
        .map((e) => e.line)
        .filter((n) => Number.isFinite(n) && n > 0),
    [errors, activeTab],
  );

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ effects: setErrorLines.of(errorLines) });
  }, [errorLines, activeTab, hasContent]);

  useEffect(() => {
    if (!jump) return;
    const view = viewRef.current;
    if (!view || jump.file !== activeRef.current) return;
    const lineNo = Math.max(1, Math.min(view.state.doc.lines, jump.line));
    const line = view.state.doc.line(lineNo);
    view.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: 'center' }) });
    view.focus();
  }, [jump]);

  return (
    <section className="studio-editor" aria-label="Code editor">
      <div className="tabs" role="tablist">
        {openTabs.map((p) => {
          const base = p.slice(p.lastIndexOf('/') + 1);
          const on = p === activeTab;
          return (
            <div
              key={p}
              role="tab"
              aria-selected={on}
              tabIndex={0}
              data-tab={p}
              className={'tab' + (on ? ' is-active' : '')}
              onClick={() => openFile(p)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') openFile(p);
              }}
            >
              <span className="tab-ico">
                <IconFiles size={12} />
              </span>
              <span className="tab-name">{base}</span>
              {dirty[p] ? <span className="tab-dirty" title={st(language, 'unsavedTitle')} /> : null}
              <button
                type="button"
                className="tab-x"
                aria-label={'Close ' + base}
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(p);
                }}
              >
                <IconX size={11} />
              </button>
            </div>
          );
        })}
        <span className="tabs-hint">{st(language, 'editorHint')}</span>
      </div>
      {hasContent ? (
        <div className="editor-host" ref={hostRef} style={{ '--studio-editor-font': fontSize + 'px' } as CSSProperties} data-active-file={activeTab} />
      ) : (
        <div className="editor-empty">
          <IconFiles size={28} />
          <strong>{st(language, 'editorEmptyTitle')}</strong>
          <span>{st(language, 'editorEmptySub')}</span>
        </div>
      )}
    </section>
  );
}
